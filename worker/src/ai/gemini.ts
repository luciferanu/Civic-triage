import { EMBEDDING_DIM, TriageLlmOutputSchema, VisionAssessmentSchema } from "@civic/shared";
import { config } from "../config.js";
import { parseJson, SYSTEM_PROMPT, triagePrompt, visionPrompt } from "./prompts.js";
import type { AiProvider } from "./types.js";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

async function call(model: string, method: string, body: unknown): Promise<any> {
  const res = await fetch(`${BASE}/${model}:${method}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": config.geminiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`Gemini ${method} failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

async function generate(parts: unknown[]): Promise<unknown> {
  const data = await call(config.geminiModel, "generateContent", {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts }],
    generationConfig: { responseMimeType: "application/json" },
  });
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p: any) => !p.thought)
    .map((p: any) => p.text ?? "")
    .join("");
  return parseJson(text);
}

export const geminiProvider: AiProvider = {
  embeddingModel: config.geminiEmbedModel,
  label: `gemini:${config.geminiModel}`,

  async embed(text, kind) {
    // gemini-embedding-2 has no taskType field; the task is expressed in the text.
    const prompt =
      kind === "query" ? `task: search result | query: ${text}`
      : kind === "document" ? `title: none | text: ${text}`
      : `task: clustering | query: ${text}`;
    const data = await call(config.geminiEmbedModel, "embedContent", {
      content: { parts: [{ text: prompt }] },
      output_dimensionality: EMBEDDING_DIM,
    });
    const values: number[] | undefined = data.embedding?.values;
    if (values?.length !== EMBEDDING_DIM) throw new Error("Gemini returned an unexpected embedding size");
    return values;
  },

  async assessPhoto(report, photo) {
    return VisionAssessmentSchema.parse(await generate([
      { inlineData: { mimeType: photo.mime, data: Buffer.from(photo.bytes).toString("base64") } },
      { text: visionPrompt(report) },
    ]));
  },

  async triage(report, sops, vision) {
    return TriageLlmOutputSchema.parse(await generate([{ text: triagePrompt(report, sops, vision) }]));
  },
};
