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
    if (!blob) return file;
    // Keep the original only when it is already a small JPG/PNG/WebP; HEIC and the like always go out as JPEG.
    if (blob.size >= file.size && /^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export const IMAGE_PROBLEM = 'Please choose a screenshot saved as JPG, PNG, WebP or HEIC.';
export const IMAGE_HEIC = 'This browser cannot open HEIC photos. Please choose a JPG or PNG screenshot instead.';
export const IMAGE_CORRUPT = 'That file is not a valid image. Please choose your payment screenshot.';

/** The file types we accept, looked up by their first bytes (the extension alone can be wrong or missing). */
function sniff(b: Uint8Array): 'jpeg' | 'png' | 'webp' | 'heic' | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp';
  // HEIC/HEIF (iPhone photos): an ISO media file whose brand is one of the HEIF family.
  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    if (['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(brand)) return 'heic';
  }
  return null;
}

/**
 * Is this a screenshot we can accept? Returns a message for the customer, or '' when it is fine.
 * Checks the extension (jpg, jpeg, png, webp), the reported type, the real file header and that the browser can open it.
 */
export async function checkImageFile(file: File): Promise<string> {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  if (ext && !['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext)) return IMAGE_PROBLEM;
  if (file.type && !/^image\/(jpeg|png|webp|heic|heif|heic-sequence|heif-sequence)$/.test(file.type)) return IMAGE_PROBLEM;
  let kind: ReturnType<typeof sniff>;
  try { kind = sniff(new Uint8Array(await file.slice(0, 12).arrayBuffer())); } catch { return IMAGE_CORRUPT; }
  if (!kind) return IMAGE_CORRUPT;
  // HEIC can only be used where the browser can open it (Safari / Chrome on iPhone); it is then converted to JPEG.
  if (typeof createImageBitmap !== 'function') return kind === 'heic' ? IMAGE_HEIC : '';
  try { (await createImageBitmap(file)).close(); } catch { return kind === 'heic' ? IMAGE_HEIC : IMAGE_CORRUPT; }
  return '';
}
