import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

function getEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing environment variable: ${key}`);
  return value;
}

export const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${getEnv("CLOUDFLARE_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: getEnv("R2_ACCESS_KEY_ID"),
    secretAccessKey: getEnv("R2_SECRET_ACCESS_KEY"),
  },
});

const BUCKET = () => getEnv("R2_BUCKET_NAME");

/**
 * Generates a presigned PUT URL for direct browser-to-R2 uploads.
 * Expires in 15 minutes by default.
 */
export async function getUploadPresignedUrl(
  key: string,
  contentType: string,
  expiresIn = 900
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: BUCKET(),
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(r2, command, { expiresIn });
}

/**
 * Generates a presigned GET URL for temporary public access.
 * Expires in 1 hour by default.
 */
export async function getDownloadPresignedUrl(
  key: string,
  expiresIn = 3600
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: BUCKET(),
    Key: key,
  });
  return getSignedUrl(r2, command, { expiresIn });
}

/**
 * Deletes an object from R2.
 */
export async function deleteObject(key: string): Promise<void> {
  await r2.send(
    new DeleteObjectCommand({
      Bucket: BUCKET(),
      Key: key,
    })
  );
}

/**
 * Returns the public CDN URL for a stored object.
 * Requires the bucket to have public access enabled.
 */
export function getPublicUrl(key: string): string {
  const cdnUrl = process.env.R2_PUBLIC_URL;
  if (!cdnUrl) throw new Error("Missing environment variable: R2_PUBLIC_URL");
  return `${cdnUrl}/${key}`;
}
