import assert from "node:assert/strict";
import { test } from "node:test";
import { EMBEDDING_DIM, TriageDecisionSchema, TriageLlmOutputSchema } from "@civic/shared";
import { mockEmbed, mockProvider, ruleSeverity } from "./ai/mock.js";
import { parseJson } from "./ai/prompts.js";

const cosine = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + v * b[i]!, 0);

test("mock embeddings are deterministic, normalised and rank similar text higher", () => {
  const a = mockEmbed("Deep pothole on MG Road");
  assert.equal(a.length, EMBEDDING_DIM);
  assert.deepEqual(a, mockEmbed("Deep pothole on MG Road"));
  assert.ok(Math.abs(cosine(a, a) - 1) < 1e-9);
  assert.ok(cosine(a, mockEmbed("Big crater on MG Road")) > cosine(a, mockEmbed("Stray dogs in the park")));
});

test("hazard keywords escalate severity but never lower it", () => {
  const report = { title: "Live wire", description: "A live wire is hanging", categoryHint: "OTHER" as const };
  assert.equal(ruleSeverity(report, "LOW"), "CRITICAL");
  assert.equal(ruleSeverity({ ...report, title: "Bin", description: "Bin is full" }, "HIGH"), "HIGH");
});

test("triage output satisfies the strict contract, including when nothing matches", async () => {
  const out = await mockProvider.triage({ title: "Something odd", description: "Cannot say what", categoryHint: "OTHER" }, [], null);
  TriageLlmOutputSchema.parse(out);
  assert.equal(out.decision.department, "GENERAL");
  assert.equal(TriageDecisionSchema.safeParse({ ...out.decision, extra: 1 }).success, false);
});

test("parseJson handles fenced model output", () => {
  assert.deepEqual(parseJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.throws(() => parseJson("no json here"));
});
