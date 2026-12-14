/** Deterministic, offline stand-in. It matches words, not meaning, and never looks at pixels. */
import { createHash } from "node:crypto";
import {
  EMBEDDING_DIM, SEVERITIES, SLA_CEILING_HOURS,
  type CategoryHint, type Department, type Severity,
} from "@civic/shared";
import type { AiProvider, Report, RetrievedSop } from "./types.js";

const STOPWORDS = new Set(("a an and are at be been by for from has have in is it its near of on or our that the " +
  "there this to was we with very please since days day my me i not no").split(" "));

const SYNONYMS: Record<string, string> = {
  crater: "pothole", potholes: "pothole", trash: "garbage", rubbish: "garbage", waste: "garbage",
  litter: "garbage", lamp: "streetlight", light: "streetlight", lights: "streetlight",
  sewage: "sewer", drainage: "drain", flooded: "flood", flooding: "flood", waterlogging: "flood",
  leaking: "leak", leakage: "leak", dogs: "dog", trees: "tree", wires: "wire", broken: "break",
  burst: "break", overflowing: "overflow", signals: "signal",
};

export function tokenize(text: string): string[] {
  return (text.toLowerCase().replace(/street[\s-]+(light|lamp)s?/g, "streetlight").match(/[a-z0-9]+/g) ?? [])
    .filter((t) => !STOPWORDS.has(t))
    .map((t) => SYNONYMS[t] ?? t);
}

export function mockEmbed(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = tokenize(text);
  for (const token of tokens.length ? tokens : ["empty"]) {
    const index = createHash("sha256").update(token).digest().readUInt32BE(0) % EMBEDDING_DIM;
    vector[index] = (vector[index] ?? 0) + 1;
  }
  const norm = Math.hypot(...vector);
  return vector.map((v) => v / norm);
}

export const HINT_DEPARTMENT: Record<CategoryHint, Department | null> = {
  ROAD: "ROADS", WATER: "WATER_SUPPLY", SEWAGE: "SEWERAGE_DRAINAGE", GARBAGE: "SANITATION",
  STREETLIGHT: "ELECTRICAL", TREE: "PARKS_HORTICULTURE", ANIMAL: "PUBLIC_HEALTH",
  TRAFFIC: "TRAFFIC", OTHER: null,
};

const ESCALATIONS: [Severity, RegExp][] = [
  ["CRITICAL", /live (wire|cable)|electrocut|exposed (wire|cable)|open manhole|manhole (is )?(open|uncovered|missing)|collaps|gas leak|sparking|(fallen|snapped) (power |electric )?(wire|cable|line)/i],
  ["HIGH", /accident|injur|burst|flood|contaminat|dirty water|bit(e|ten)\b|blocking (the )?(road|traffic)|school|hospital|overflow/i],
];

const higher = (a: Severity, b: Severity) => (SEVERITIES.indexOf(a) <= SEVERITIES.indexOf(b) ? a : b);

export function ruleSeverity(report: Report, base: Severity): Severity {
  const text = `${report.title} ${report.description}`;
  const hit = ESCALATIONS.find(([, pattern]) => pattern.test(text));
  return hit ? higher(hit[0], base) : base;
}

export function rankSops(report: Report, sops: RetrievedSop[]): RetrievedSop[] {
  const department = HINT_DEPARTMENT[report.categoryHint];
  const score = (s: RetrievedSop) => s.similarity + (s.department === department ? 0.25 : 0);
  return [...sops].sort((a, b) => score(b) - score(a) || a.sopId.localeCompare(b.sopId));
}

export const mockProvider: AiProvider = {
  embeddingModel: "mock-hash-v1",
  label: "mock",

  async embed(text) {
    return mockEmbed(text);
  },

  async assessPhoto(report) {
    return {
      severity: ruleSeverity(report, "LOW"),
      summary: "Photo attached but NOT analysed (mock mode). Severity here is derived from the report text only.",
      matches_description: true,
    };
  },

  async triage(report, sops, vision) {
    const best = rankSops(report, sops)[0];
    const relevant = best && (best.similarity >= 0.05 || best.department === HINT_DEPARTMENT[report.categoryHint]);
    const severity = higher(ruleSeverity(report, relevant ? best.baseSeverity : "LOW"), vision?.severity ?? "LOW");
    const slaHours = Math.min(relevant ? best.slaHours : SLA_CEILING_HOURS[severity], SLA_CEILING_HOURS[severity]);
    return {
      decision: {
        department: relevant ? best.department : "GENERAL",
        severity,
        sla_hours: slaHours,
        recommended_action: relevant
          ? `Assign to ${best.department} and follow ${best.sopId} (${best.title}). Verify on site within ${slaHours} hours.`
          : "No matching SOP. An officer should review and route this manually.",
        cited_sop_ids: relevant ? [best.sopId] : [],
      },
      reasoning: relevant
        ? `Rule-based triage: closest SOP by word overlap and category is ${best.sopId} (similarity ${best.similarity.toFixed(2)}). Severity ${severity} from the SOP base level and hazard keywords.`
        : "Rule-based triage: nothing in the SOP library matched this report.",
    };
  },
};
