const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 Mo

export async function compressImageFile(file: File, maxDim = 1280): Promise<string> {
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    throw new Error('Format non supporté. Utilisez JPG, PNG ou WebP.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('L’image dépasse la taille maximale autorisée de 5 Mo.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de lire ce fichier image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Fichier image corrompu ou illisible.'));
    el.src = rawDataUrl;
  });

  const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round((img.width || maxDim) * ratio));
  const height = Math.max(1, Math.round((img.height || maxDim) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  ctx.drawImage(img, 0, 0, width, height);
  const outMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
  const compressed = canvas.toDataURL(outMime, 0.85);
  return compressed.startsWith('data:image/') ? compressed : rawDataUrl;
}
