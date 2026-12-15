import { checkImageFile, IMAGE_CORRUPT, IMAGE_HEIC, IMAGE_PROBLEM } from './image-compress';

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const JPG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];
const file = (name: string, bytes: number[], type = '') => new File([new Uint8Array(bytes)], name, { type });

describe('checkImageFile', () => {
  it('accepts jpg and png with a real header', async () => {
    expect(await checkImageFile(file('shot.png', PNG, 'image/png'))).toBe('');
    expect(await checkImageFile(file('shot.JPG', JPG, 'image/jpeg'))).toBe('');
  });
  it('rejects other extensions', async () => {
    expect(await checkImageFile(file('receipt.pdf', PNG))).toBe(IMAGE_PROBLEM);
    expect(await checkImageFile(file('a.gif', JPG, 'image/gif'))).toBe(IMAGE_PROBLEM);
  });
  it('rejects a renamed non-image', async () => {
    expect(await checkImageFile(file('fake.png', [0x25, 0x50, 0x44, 0x46, 0x2d, 0, 0, 0, 0, 0, 0, 0], 'image/png'))).toBe(IMAGE_CORRUPT);
  });
  it('lets HEIC through the type and header checks; where the browser cannot open it the message says so', async () => {
    const HEIC = [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63];
    expect(await checkImageFile(file('IMG_1.HEIC', HEIC, 'image/heic'))).toBe(IMAGE_HEIC);   // the test browser has no HEIC decoder
    expect(await checkImageFile(file('IMG_1.heic', [0x25, 0x50, 0x44, 0x46, 0x2d, 0, 0, 0, 0, 0, 0, 0]))).toBe(IMAGE_CORRUPT);   // a PDF in disguise
  });
  it('accepts a name with no extension when the header is a real image', async () => {
    expect(await checkImageFile(file('image', PNG))).toBe('');
  });
});
