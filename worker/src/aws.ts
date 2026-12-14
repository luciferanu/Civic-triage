import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { SQSClient } from "@aws-sdk/client-sqs";
import type { Photo } from "./ai/types.js";
import { config } from "./config.js";

const local = config.awsEndpoint
  ? { endpoint: config.awsEndpoint, credentials: { accessKeyId: "test", secretAccessKey: "test" } }
  : {};

const s3 = new S3Client({ region: config.region, forcePathStyle: Boolean(config.awsEndpoint), ...local });
export const sqs = new SQSClient({ region: config.region, ...local });

/** Checks magic bytes; the declared content type comes from the uploader and is not trusted. */
function sniff(b: Uint8Array): Photo["mime"] | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const tag = (from: number) => String.fromCharCode(...b.slice(from, from + 4));
  if (tag(0) === "RIFF" && tag(8) === "WEBP") return "image/webp";
  return null;
}

export async function loadPhoto(key: string): Promise<Photo> {
  const res = await s3.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
  const bytes = await res.Body!.transformToByteArray();
  const mime = sniff(bytes);
  if (!mime) throw new Error("Uploaded file is not a JPEG, PNG or WebP image");
  return { bytes, mime };
}
