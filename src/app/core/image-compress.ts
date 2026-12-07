/**
 * Shrinks a phone screenshot before upload: longest side to `maxSide` px, re-encoded as JPEG.
 * A 3–5 MB screenshot usually lands around 150–300 KB. Falls back to the original file if the browser can't decode it.
 */
export async function compressImage(file: File, maxSide = 1200, quality = 0.7): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('NOT_AN_IMAGE');
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff';               // PNG transparency would turn black in JPEG
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
