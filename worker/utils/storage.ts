import {
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { r2 } from "@/lib/r2";
import fs from "node:fs";
import path from "node:path";
import stream from "node:stream";
import { promisify } from "node:util";

const pipeline = promisify(stream.pipeline);

const BUCKET = process.env.R2_BUCKET_NAME!;

/**
 * Downloads an R2 object to a local temp path.
 * Returns the written path.
 */
export async function downloadFromR2(
  fileKey: string,
  destPath: string
): Promise<string> {
  const cmd = new GetObjectCommand({ Bucket: BUCKET, Key: fileKey });
  const response = await r2.send(cmd);

  if (!response.Body) {
    throw new Error(`R2 object ${fileKey} returned empty body`);
  }

  await fs.promises.mkdir(path.dirname(destPath), { recursive: true });

  const body = response.Body as stream.Readable;
  const writeStream = fs.createWriteStream(destPath);
  await pipeline(body, writeStream);

  return destPath;
}

/**
 * Uploads a local file to R2.
 * Returns the fileKey.
 */
export async function uploadToR2(
  localPath: string,
  fileKey: string,
  contentType: string
): Promise<string> {
  const body = fs.createReadStream(localPath);
  const stat = await fs.promises.stat(localPath);

  await r2.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: fileKey,
      Body: body,
      ContentType: contentType,
      ContentLength: stat.size,
    })
  );

  return fileKey;
}

/**
 * Creates a unique temp directory for a job and returns a helper
 * for building paths inside it. Cleans up on dispose().
 */
export function createTempDir(jobId: string) {
  const dir = path.join(
    process.env.WORKER_TEMP_DIR ?? "/tmp/clipforge",
    jobId
  );

  return {
    dir,
    path: (...segments: string[]) => path.join(dir, ...segments),
    async init() {
      await fs.promises.mkdir(dir, { recursive: true });
    },
    async dispose() {
      await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => null);
    },
  };
}
