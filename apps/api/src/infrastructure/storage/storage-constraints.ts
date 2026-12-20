import { createHash } from 'node:crypto';
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
