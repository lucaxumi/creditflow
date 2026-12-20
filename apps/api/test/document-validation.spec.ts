import {
  detectMime,
  validateUpload,
  MAX_FILE_BYTES,
} from '../src/modules/documents/document-validation';
import { sha256 } from '../src/infrastructure/storage/storage-constraints';

const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ/wAAAAASUVORK5CYII=',
  'base64',
);
// Signature-level test, not a complete image decoder.
const jpeg = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');
const file = (buffer: Buffer, mimetype = 'application/pdf', name = '../../demo.pdf') =>
  ({ buffer, size: buffer.length, mimetype, originalname: name }) as Express.Multer.File;
describe('private document content validation', () => {
  it.each([
    [pdf, 'application/pdf'],
    [png, 'image/png'],
    [jpeg, 'image/jpeg'],
  ] as const)('recognises allowed content signatures', (bytes, mime) => {
    expect(detectMime(bytes)).toBe(mime);
  });
  it.each([
    Buffer.from('MZ executable'),
    Buffer.from('<html>text</html>'),
    pdf.subarray(0, -7),
    png.subarray(0, -12),
    jpeg.subarray(0, -2),
  ])('rejects disallowed or truncated content', (bytes) => {
    expect(() => detectMime(bytes)).toThrow('Only PDF, JPEG and PNG');
  });
  it('rejects empty and oversize payloads, allows exactly 10 MiB', () => {
    expect(() => detectMime(Buffer.alloc(0))).toThrow('empty');
    expect(() => detectMime(Buffer.alloc(MAX_FILE_BYTES + 1))).toThrow('10 MiB');
    const big = Buffer.alloc(MAX_FILE_BYTES, 32);
    pdf.copy(big);
    Buffer.from('%%EOF\n').copy(big, MAX_FILE_BYTES - 6);
    expect(detectMime(big)).toBe('application/pdf');
  });
  it('rejects declared MIME mismatch and invalid Multer input', () => {
    expect(() => validateUpload(file(pdf, 'image/png'))).toThrow('does not match');
    expect(() => validateUpload(undefined)).toThrow('One file');
    expect(() => validateUpload({ ...file(pdf), size: 1 })).toThrow('One file');
  });
  it('sanitises a display filename, normalises extension and computes exact digest', () => {
    const meta = validateUpload(file(pdf, 'application/pdf', '..\\..\\report\r\n.exe'));
    expect(meta).toEqual({
      mime: 'application/pdf',
      displayName: 'report__.pdf',
      size: pdf.length,
      sha256: sha256(pdf),
    });
  });
});
