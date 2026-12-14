import type { CategoryHint, Department, Severity, TriageLlmOutput, VisionAssessment } from "@civic/shared";

export interface Photo { bytes: Uint8Array; mime: "image/jpeg" | "image/png" | "image/webp" }

export interface Report { title: string; description: string; categoryHint: CategoryHint }

export interface RetrievedSop {
  sopId: string;
  title: string;
  department: Department;
  baseSeverity: Severity;
  slaHours: number;
  content: string;
  similarity: number;
}

export interface AiProvider {
  /** Stored next to every vector so embeddings from different models are never compared. */
  embeddingModel: string;
  label: string;
  embed(text: string, kind: "query" | "document" | "ticket"): Promise<number[]>;
  assessPhoto(report: Report, photo: Photo): Promise<VisionAssessment>;
  triage(report: Report, sops: RetrievedSop[], vision: VisionAssessment | null): Promise<TriageLlmOutput>;
}
