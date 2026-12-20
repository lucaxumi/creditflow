import { Inject, Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import { APP_CONFIG, type AppConfig } from '../../config/environment';
import { MAX_FILE_BYTES, sha256 } from './storage-constraints';

// Vendor-independent S3 API. No storage addresses or credentials in responses.
@Injectable()
export class ObjectStorage implements OnModuleDestroy {
  private readonly client?: S3Client;
  private readonly bucket = 'creditflow-documents';

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    if (!config.storage) return;
    this.client = new S3Client({
      endpoint: config.storage.endpoint,
      region: 'us-east-1',
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.storage.accessKey,
        secretAccessKey: config.storage.secretKey,
      },
      maxAttempts: 1,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  async put(key: string, data: Buffer, mime: string) {
    try {
      if (!this.client) throw new Error('Unconfigured');
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: data,
          ContentType: mime,
          ContentLength: data.length,
          IfNoneMatch: '*',
        }),
        { abortSignal: AbortSignal.timeout(8000) },
      );
    } catch {
      throw new ServiceUnavailableException('Private document storage unavailable');
    }
  }

  async get(key: string, size: number, expectedHash: string): Promise<Buffer> {
    const signal = AbortSignal.timeout(8000);
    try {
      if (!this.client) throw new Error('Unconfigured');
      const object = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
        { abortSignal: signal },
      );
      const stream = object.Body;
      if (!(stream instanceof Readable)) throw new Error('Invalid object body');
      if (object.ContentLength !== size || size < 1 || size > MAX_FILE_BYTES) {
        stream.destroy();
        throw new Error('Unexpected object length');
      }
      const abort = () => stream.destroy(new Error('Storage timeout'));
      signal.addEventListener('abort', abort, { once: true });
      try {
        if (signal.aborted) abort();
        const chunks: Buffer[] = [];
        let total = 0;
        for await (const raw of stream) {
          const chunk = Buffer.from(raw);
          total += chunk.length;
          if (total > size || total > MAX_FILE_BYTES) {
            stream.destroy();
            throw new Error('Unexpected object length');
          }
          chunks.push(chunk);
        }
        const bytes = Buffer.concat(chunks);
        if (total !== size || sha256(bytes) !== expectedHash) throw new Error('Integrity mismatch');
        return bytes;
      } finally {
        signal.removeEventListener('abort', abort);
      }
    } catch {
      throw new ServiceUnavailableException('Document unavailable or integrity check failed');
    }
  }

  async check(): Promise<boolean> {
    try {
      if (!this.client) return false;
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }), {
        abortSignal: AbortSignal.timeout(3000),
      });
      return true;
    } catch {
      return false;
    }
  }

  onModuleDestroy() {
    this.client?.destroy();
  }
}
