import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

let client: S3Client | undefined;

function getR2Client(): S3Client {
  if (client) return client;

  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const endpoint = process.env.R2_ENDPOINT?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey || !endpoint) {
    throw new Error('La configuration de stockage R2 est incomplète.');
  }

  client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
  return client;
}

function getBucketName(): string {
  const bucketName = process.env.R2_BUCKET_NAME?.trim();
  if (!bucketName) throw new Error('Le nom du bucket R2 est manquant.');
  return bucketName;
}

function getPrivateBucketName(): string {
  const bucketName = process.env.R2_KYC_BUCKET_NAME?.trim();
  if (!bucketName || bucketName === getBucketName()) {
    throw new Error('Configurez un bucket R2 privé distinct dans R2_KYC_BUCKET_NAME.');
  }
  return bucketName;
}

export async function uploadR2Object(
  key: string,
  body: Buffer,
  contentType: string,
  isPrivate = false,
): Promise<void> {
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: isPrivate ? getPrivateBucketName() : getBucketName(),
      Key: key,
      Body: body,
      ContentLength: body.length,
      ContentType: contentType,
      ...(isPrivate ? {} : { CacheControl: 'public, max-age=31536000, immutable' }),
    }),
  );
}

export async function getPublicR2Object(key: string): Promise<{ body: Uint8Array; contentType: string }> {
  if (!key.startsWith('images/') || key.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Clé d’image publique invalide.');
  }
  const result = await getR2Client().send(
    new GetObjectCommand({ Bucket: getBucketName(), Key: key }),
  );
  if (!result.Body) throw new Error('Image publique introuvable dans R2.');
  return {
    body: await result.Body.transformToByteArray(),
    contentType: result.ContentType || 'application/octet-stream',
  };
}

export async function privateR2ObjectExists(key: string): Promise<boolean> {
  return (await getPrivateR2ObjectMetadata(key)) !== null;
}

export async function getPrivateR2ObjectMetadata(
  key: string,
): Promise<{ contentType?: string } | null> {
  try {
    const result = await getR2Client().send(
      new HeadObjectCommand({ Bucket: getPrivateBucketName(), Key: key }),
    );
    return { contentType: result.ContentType };
  } catch (error) {
    const statusCode =
      typeof error === 'object' && error !== null && '$metadata' in error
        ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
        : undefined;
    if (statusCode === 404) return null;
    throw error;
  }
}

export async function signPrivateR2Object(
  key: string,
  contentType = 'application/octet-stream',
): Promise<string> {
  const filename = key.split('/').pop()?.replace(/["\\\r\n]/g, '') || 'document';
  return getSignedUrl(
    getR2Client(),
    new GetObjectCommand({
      Bucket: getPrivateBucketName(),
      Key: key,
      ResponseContentType: contentType,
      ResponseContentDisposition: `inline; filename="${filename}"`,
    }),
    { expiresIn: 300 },
  );
}

export function getPublicR2Url(key: string): string {
  const baseUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '');
  if (!baseUrl) throw new Error('L’URL publique R2 est manquante.');
  return `${baseUrl}/${key}`;
}
