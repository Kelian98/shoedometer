// Shrink a photo before storing it: a phone picture (3–5 MB) becomes a ~100 KB JPEG.

const MAX_SIZE = 600; // px, longest side
const QUALITY = 0.8;

/** Decode an image file, honouring the photo's EXIF orientation. */
async function decode(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Fall through to <img> decoding (older Safari, unusual formats).
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Resize an image file so its longest side is at most MAX_SIZE px.
 * Resolves to a JPEG Blob; rejects if the file is not a readable image.
 */
export async function resizeImage(file) {
  const source = await decode(file);
  const width = source.width;
  const height = source.height;
  const scale = Math.min(1, MAX_SIZE / Math.max(width, height));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close?.();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob) throw new Error('Could not encode image');
  return blob;
}
