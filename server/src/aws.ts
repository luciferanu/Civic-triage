import { randomUUID } from "node:crypto";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { GetQueueUrlCommand, SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { MAX_PHOTO_BYTES, type PresignRequest, type PresignResponse, type TriageJob } from "@civic/shared";
import { config } from "./config.js";

const local = config.awsEndpoint
  ? { endpoint: config.awsEndpoint, credentials: { accessKeyId: "test", secretAccessKey: "test" } }
  : {};

const s3 = new S3Client({
  region: config.region,
  forcePathStyle: Boolean(config.awsEndpoint),
  // Otherwise presigned PUTs carry a checksum of an empty body and browser uploads fail.
  requestChecksumCalculation: "WHEN_REQUIRED",
  ...local,
});
const sqs = new SQSClient({ region: config.region, ...local });

const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

export async function presignUpload({ contentType, sizeBytes }: PresignRequest): Promise<PresignResponse> {
  const photoKey = `uploads/${randomUUID()}.${EXTENSIONS[contentType]}`;
  const command = new PutObjectCommand({
    Bucket: config.bucket, Key: photoKey, ContentType: contentType, ContentLength: sizeBytes,
  });
  const uploadUrl = await getSignedUrl(s3, command, {
    expiresIn: 300,
    signableHeaders: new Set(["content-type", "content-length"]),
  });
  return { uploadUrl, photoKey };
}

export async function photoExists(key: string): Promise<boolean> {
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
    return (head.ContentLength ?? 0) <= MAX_PHOTO_BYTES;
  } catch (err) {
    if ((err as { name?: string }).name === "NotFound") return false;
    throw err;
  }
}

export function presignDownload(key: string): Promise<string> {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: config.bucket, Key: key }), { expiresIn: 900 });
}

let queueUrl: string | undefined;
export async function enqueueTriage(job: TriageJob): Promise<void> {
  queueUrl ??= (await sqs.send(new GetQueueUrlCommand({ QueueName: config.queueName }))).QueueUrl;
  await sqs.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify(job) }));
}
