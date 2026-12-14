import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Works from both src/ and dist/: each is two levels below the repo root.
const envFile = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = (name: string, fallback: string) => process.env[name]?.trim() || fallback;

export const config = {
  databaseUrl: env("DATABASE_URL", "postgresql://civic:civic@localhost:5433/civic"),
  awsEndpoint: process.env.LOCAL_AWS_ENDPOINT?.trim() || undefined,
  region: env("AWS_REGION", "us-east-1"),
  bucket: env("S3_BUCKET", "civic-triage-photos"),
  queueName: env("SQS_QUEUE_NAME", "civic-triage-queue"),
  port: Number(env("PORT", "4000")),
  host: env("HOST", "127.0.0.1"),
  corsOrigin: env("CORS_ORIGIN", "http://localhost:5173"),
};
