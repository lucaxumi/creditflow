import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { MAX_FILE_BYTES, sha256 } from '../../infrastructure/storage/storage-constraints';
export { MAX_FILE_BYTES } from '../../infrastructure/storage/storage-constraints';

export type AllowedMime = 'application/pdf' | 'image/jpeg' | 'image/png';

// Reject obvious truncation and mismatched signatures. This is format
// identification, NOT a full decoder, sanitiser, or malware scan.
export function detectMime(data: Buffer): AllowedMime {
  if (!data.length) throw new BadRequestException('File is empty');
  if (data.length > MAX_FILE_BYTES)
    throw new PayloadTooLargeException('Maximum file size is 10 MiB');
  if (
    /^%PDF-(1\.[0-7]|2\.0)[\r\n]/.test(data.subarray(0, 10).toString('latin1')) &&
    /%%EOF[\t\n\r\f ]*$/.test(data.subarray(-1024).toString('latin1'))
  )
    return 'application/pdf';
  if (
    data.length >= 4 &&
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data[2] === 0xff &&
    data.at(-2) === 0xff &&
    data.at(-1) === 0xd9
  )
    return 'image/jpeg';
  if (
    data.length >= 45 &&
    data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
    data.readUInt32BE(8) === 13 &&
    data.subarray(12, 16).toString('ascii') === 'IHDR' &&
    data.readUInt32BE(16) > 0 &&
    data.readUInt32BE(20) > 0 &&
    data.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'))
  )
    return 'image/png';
  throw new UnsupportedMediaTypeException('Only PDF, JPEG and PNG content is accepted');
}

export function validateUpload(file: Express.Multer.File | undefined) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.size !== file.buffer.length)
    throw new BadRequestException('One file is required');
  const mime = detectMime(file.buffer);
  if (file.mimetype !== mime)
    throw new UnsupportedMediaTypeException('Declared MIME type does not match file content');
  const base = (file.originalname.split(/[\\/]/).pop() ?? '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 140);
  const extension = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
  const displayName = (base.replace(/\.[^.]*$/, '') || 'document') + '.' + extension;
  return { mime, displayName, sha256: sha256(file.buffer), size: file.buffer.length };
}
