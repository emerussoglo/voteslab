export interface UploadResult {
  key: string;
  url?: string;
  name: string;
  contentType: string;
}

async function uploadFile(
  file: File,
  endpoint: '/api/upload' | '/api/upload/kyc',
): Promise<UploadResult> {
  const response = await fetch(endpoint, {
    method: 'POST',
    credentials: 'include', 
    headers: {   
      'Content-Type': file.type, 
      'X-Requested-With': 'VotesLab', 
    },
    body: file,
  });
  const data = (await response.json().catch(() => ({}))) as {
    key?: string;
    url?: string;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(data.error || `Échec de l’envoi du fichier (${response.status}).`);
  }
  if (!data.key) throw new Error('Le serveur n’a pas confirmé le stockage du fichier.');
  return { key: data.key, url: data.url, name: file.name, contentType: file.type };
}

export function uploadPublicImage(file: File): Promise<UploadResult> {
  return uploadFile(file, '/api/upload');
}

export function uploadPrivateKycFile(file: File): Promise<UploadResult> {
  return uploadFile(file, '/api/upload/kyc');
}
