import { BedrockRuntimeClient, ConverseCommand, InvokeModelCommand, type ContentBlock } from "@aws-sdk/client-bedrock-runtime";
import { EMBEDDING_DIM, TriageLlmOutputSchema, VisionAssessmentSchema } from "@civic/shared";
import { config } from "../config.js";
import { parseJson, SYSTEM_PROMPT, triagePrompt, visionPrompt } from "./prompts.js";
import type { AiProvider } from "./types.js";

let client: BedrockRuntimeClient | undefined;
const bedrock = () => (client ??= new BedrockRuntimeClient({ region: config.bedrockRegion }));

async function converse(content: ContentBlock[]): Promise<unknown> {
  const res = await bedrock().send(new ConverseCommand({
    modelId: config.bedrockModel,
    system: [{ text: SYSTEM_PROMPT }],
    messages: [{ role: "user", content }],
    inferenceConfig: { maxTokens: 4000 },
  }), { abortSignal: AbortSignal.timeout(60_000) });
  const text = (res.output?.message?.content ?? []).map((block) => block.text ?? "").join("");
  return parseJson(text);
}

export const bedrockProvider: AiProvider = {
  embeddingModel: config.bedrockEmbedModel,
  label: `bedrock:${config.bedrockModel}`,

  async embed(text) {
    const res = await bedrock().send(new InvokeModelCommand({
      modelId: config.bedrockEmbedModel,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({ inputText: text, dimensions: EMBEDDING_DIM, normalize: true }),
    }));
    const values: number[] | undefined = JSON.parse(Buffer.from(res.body).toString("utf8")).embedding;
    if (values?.length !== EMBEDDING_DIM) throw new Error("Bedrock returned an unexpected embedding size");
    return values;
  },

  async assessPhoto(report, photo) {
    const format = photo.mime.split("/")[1] as "jpeg" | "png" | "webp";
    return VisionAssessmentSchema.parse(await converse([
      { image: { format, source: { bytes: photo.bytes } } },
      { text: visionPrompt(report) },
    ]));
  },

  async triage(report, sops, vision) {
    return TriageLlmOutputSchema.parse(await converse([{ text: triagePrompt(report, sops, vision) }]));
  },
};
