/**
 * Storage abstraction — local filesystem or S3-compatible.
 * Configured via env.STORAGE_DRIVER.
 *
 * Local:  files saved under STORAGE_PATH/<key>
 *         served via GET /api/v1/attachments/:id (proxied)
 * S3:     files uploaded to STORAGE_BUCKET/<key>
 *         served via pre-signed GET URL (1h TTL)
 */

import { createReadStream, createWriteStream } from "fs";
import { mkdir, unlink } from "fs/promises";
import { dirname, join } from "path";
import { pipeline } from "stream/promises";
import type { Readable } from "stream";
import { env } from "./env.js";

export interface StoredFile {
  key: string;
  size_bytes: number;
}

export interface StorageDriver {
  put(key: string, stream: Readable, mimeType: string, sizeBytes: number): Promise<StoredFile>;
  getStream(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
  /** Returns a URL the client can use to download the file. */
  getUrl(key: string, attachmentId: string): Promise<string>;
}

// ── Local storage ─────────────────────────────────────────────────────────────

class LocalStorage implements StorageDriver {
  private base: string;

  constructor(basePath: string) {
    this.base = basePath;
  }

  private filePath(key: string): string {
    return join(this.base, key);
  }

  async put(key: string, stream: Readable, _mimeType: string, sizeBytes: number): Promise<StoredFile> {
    const dest = this.filePath(key);
    await mkdir(dirname(dest), { recursive: true });
    const out = createWriteStream(dest);
    await pipeline(stream, out);
    return { key, size_bytes: sizeBytes };
  }

  async getStream(key: string): Promise<Readable> {
    return createReadStream(this.filePath(key));
  }

  async delete(key: string): Promise<void> {
    await unlink(this.filePath(key)).catch(() => {});
  }

  async getUrl(_key: string, attachmentId: string): Promise<string> {
    // Served via the /attachments/:id route (streamed from disk)
    return `/api/v1/attachments/${attachmentId}`;
  }
}

// ── S3 storage ─────────────────────────────────────────────────────────────────

class S3Storage implements StorageDriver {
  private client: import("@aws-sdk/client-s3").S3Client;
  private bucket: string;

  constructor() {
    // Dynamic import — only loaded when STORAGE_DRIVER=s3
    const {
      S3Client,
    } = require("@aws-sdk/client-s3") as typeof import("@aws-sdk/client-s3");

    this.bucket = env.STORAGE_BUCKET ?? (() => { throw new Error("STORAGE_BUCKET required for s3 driver"); })();
    this.client = new S3Client({
      region: env.STORAGE_REGION ?? "us-east-1",
      ...(env.STORAGE_ENDPOINT ? { endpoint: env.STORAGE_ENDPOINT, forcePathStyle: true } : {}),
      credentials: env.STORAGE_ACCESS_KEY_ID
        ? {
            accessKeyId: env.STORAGE_ACCESS_KEY_ID,
            secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY ?? "",
          }
        : undefined,
    });
  }

  async put(key: string, stream: Readable, mimeType: string, sizeBytes: number): Promise<StoredFile> {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: stream,
        ContentType: mimeType,
        ContentLength: sizeBytes,
      }),
    );
    return { key, size_bytes: sizeBytes };
  }

  async getStream(key: string): Promise<Readable> {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return res.Body as Readable;
  }

  async delete(key: string): Promise<void> {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async getUrl(key: string, _attachmentId: string): Promise<string> {
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: 3600 },
    );
  }
}

// ── Singleton ────────────────────────────────────────────────────────────────

let _storage: StorageDriver | null = null;

export function getStorage(): StorageDriver {
  if (!_storage) {
    _storage = env.STORAGE_DRIVER === "s3" ? new S3Storage() : new LocalStorage(env.STORAGE_PATH);
  }
  return _storage;
}
