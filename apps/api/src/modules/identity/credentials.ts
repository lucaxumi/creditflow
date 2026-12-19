import { Algorithm, hash, verify } from '@node-rs/argon2';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';

export const ACCESS_SECONDS = 600;
export const REFRESH_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;
const ISSUER = 'creditflow';
const AUDIENCE = 'creditflow-api';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const newSecret = (): string => randomBytes(32).toString('hex');
export const digest = (token: string): string => createHash('sha256').update(token).digest('hex');
export const passwordHash = (password: string): Promise<string> =>
  hash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
    outputLen: 32,
  });

export async function passwordMatches(encoded: string, password: string): Promise<boolean> {
  try {
    return await verify(encoded, password);
  } catch {
    return false;
  }
}

export function makeAccessToken(secret: string, userId: string, familyId: string): string {
  return jwt.sign({ sid: familyId }, Buffer.from(secret, 'hex'), {
    algorithm: 'HS256',
    issuer: ISSUER,
    audience: AUDIENCE,
    subject: userId,
    expiresIn: ACCESS_SECONDS,
  });
}

export function parseAccessToken(
  secret: string,
  token: string,
): { userId: string; familyId: string } {
  const payload = jwt.verify(token, Buffer.from(secret, 'hex'), {
    algorithms: ['HS256'],
    issuer: ISSUER,
    audience: AUDIENCE,
  });
  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    !UUID.test(payload.sub) ||
    typeof payload.sid !== 'string' ||
    !UUID.test(payload.sid) ||
    typeof payload.exp !== 'number'
  ) {
    throw new Error('Invalid access token');
  }
  return { userId: payload.sub, familyId: payload.sid };
}

// Signed double-submit token; bound to the particular opaque refresh credential.
export const csrfToken = (secret: string, refresh: string): string =>
  createHmac('sha256', Buffer.from(secret, 'hex')).update('csrf:v1:').update(refresh).digest('hex');

export function safeEqual(a: string, b: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(a) || !/^[0-9a-f]{64}$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
