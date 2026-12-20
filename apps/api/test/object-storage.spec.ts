import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AppConfig } from '../src/config/environment';
import { ObjectStorage } from '../src/infrastructure/storage/object-storage.service';
import { sha256 } from '../src/infrastructure/storage/storage-constraints';

describe('S3 adapter integrity and fail-closed behaviour', () => {
  let server: Server, storage: ObjectStorage;
  const payload = Buffer.from('synthetic object'),
    different = Buffer.from('tampered contents');
  let returned = payload;
  let putBody: Buffer, auth: string | undefined, conditional: string | undefined;
  const config = (endpoint?: string) =>
    ({
      storage: endpoint
        ? { endpoint, accessKey: 'a'.repeat(32), secretKey: 'b'.repeat(64) }
        : undefined,
    }) as AppConfig;
  beforeAll(async () => {
    server = createServer(async (req, res) => {
      auth = req.headers.authorization;
      if (req.method === 'HEAD') {
        res.writeHead(200).end();
        return;
      }
      if (req.method === 'PUT') {
        conditional = req.headers['if-none-match'] as string | undefined;
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(Buffer.from(c));
        putBody = Buffer.concat(chunks);
        res.writeHead(200, { ETag: '"synthetic"' }).end();
        return;
      }
      res
        .writeHead(200, {
          'Content-Length': returned.length,
          'Content-Type': 'application/octet-stream',
        })
        .end(returned);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    storage = new ObjectStorage(
      config('http://127.0.0.1:' + (server.address() as AddressInfo).port),
    );
  });
  afterAll(async () => {
    storage.onModuleDestroy();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  });
  it('writes a signed create-only object and probes the bucket', async () => {
    expect(await storage.check()).toBe(true);
    await storage.put('test-object', payload, 'application/pdf');
    expect(auth).toMatch(/^AWS4-HMAC-SHA256 /);
    expect(conditional).toBe('*');
    expect(putBody).toEqual(payload);
  });
  it('returns exact bytes only if digest and size are valid', async () => {
    returned = payload;
    expect(await storage.get('test-object', payload.length, sha256(payload))).toEqual(payload);
    returned = different;
    await expect(storage.get('test-object', different.length, sha256(payload))).rejects.toThrow(
      'integrity check failed',
    );
    await expect(storage.get('test-object', payload.length, sha256(payload))).rejects.toThrow(
      'integrity check failed',
    );
  });
  it('fails closed when not configured', async () => {
    const missing = new ObjectStorage(config());
    expect(await missing.check()).toBe(false);
    await expect(missing.put('test', payload, 'application/pdf')).rejects.toThrow('unavailable');
  });
});
