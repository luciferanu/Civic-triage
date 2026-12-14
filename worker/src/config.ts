import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envFile = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = (name: string, fallback: string) => process.env[name]?.trim() || fallback;

function resolveProvider(): "mock" | "gemini" | "bedrock" {
  const choice = env("AI_PROVIDER", "auto").toLowerCase();
  if (choice === "mock" || choice === "bedrock") return choice;
  if (choice === "gemini") {
    if (!process.env.GEMINI_API_KEY?.trim()) throw new Error("AI_PROVIDER=gemini needs GEMINI_API_KEY");
    return "gemini";
  }
  if (choice !== "auto") throw new Error(`Unknown AI_PROVIDER "${choice}"`);
  return process.env.GEMINI_API_KEY?.trim() ? "gemini" : "mock";
}

const provider = resolveProvider();
const DEFAULT_SIMILARITY = { mock: 0.35, gemini: 0.82, bedrock: 0.7 };

export const config = {
  databaseUrl: env("DATABASE_URL", "postgresql://civic:civic@localhost:5433/civic"),
  awsEndpoint: process.env.LOCAL_AWS_ENDPOINT?.trim() || undefined,
  region: env("AWS_REGION", "us-east-1"),
  bucket: env("S3_BUCKET", "civic-triage-photos"),
  queueName: env("SQS_QUEUE_NAME", "civic-triage-queue"),
  provider,
  geminiKey: env("GEMINI_API_KEY", ""),
  geminiModel: env("GEMINI_MODEL", "gemini-3.8-flash"),
  geminiEmbedModel: env("GEMINI_EMBED_MODEL", "gemini-embedding-2"),
  bedrockRegion: env("BEDROCK_REGION", "us-east-1"),
  bedrockModel: env("BEDROCK_MODEL_ID", "global.anthropic.claude-sonnet-5-5"),
  bedrockEmbedModel: env("BEDROCK_EMBED_MODEL_ID", "amazon.titan-embed-text-v2:0"),
  duplicateRadiusM: Number(env("DUPLICATE_RADIUS_M", "200")),
  duplicateSimilarity: Number(env("DUPLICATE_SIMILARITY", String(DEFAULT_SIMILARITY[provider]))),
  apiUrl: `http://127.0.0.1:${env("PORT", "4000")}`,
};
