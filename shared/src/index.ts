import { z } from "zod";

export const TICKET_STATUSES = ["PENDING_TRIAGE", "TRIAGED", "IN_PROGRESS", "RESOLVED"] as const;
export const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
export const DEPARTMENTS = [
  "ROADS", "WATER_SUPPLY", "SEWERAGE_DRAINAGE", "SANITATION", "ELECTRICAL",
  "PARKS_HORTICULTURE", "PUBLIC_HEALTH", "TRAFFIC", "GENERAL",
] as const;
export const CATEGORY_HINTS = [
  "ROAD", "WATER", "SEWAGE", "GARBAGE", "STREETLIGHT", "TREE", "ANIMAL", "TRAFFIC", "OTHER",
] as const;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Kept under the Bedrock Converse per-image limit. */
export const MAX_PHOTO_BYTES = 3_750_000;
export const EMBEDDING_DIM = 1024;

export const TicketStatusSchema = z.enum(TICKET_STATUSES);
export const SeveritySchema = z.enum(SEVERITIES);
export const DepartmentSchema = z.enum(DEPARTMENTS);
export const CategoryHintSchema = z.enum(CATEGORY_HINTS);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;
export type Severity = z.infer<typeof SeveritySchema>;
export type Department = z.infer<typeof DepartmentSchema>;
export type CategoryHint = z.infer<typeof CategoryHintSchema>;

/** Longest SLA permitted per severity; the worker caps model output to this. */
export const SLA_CEILING_HOURS: Record<Severity, number> = { CRITICAL: 4, HIGH: 24, MEDIUM: 72, LOW: 168 };

/** Officer-initiated transitions. PENDING_TRIAGE -> TRIAGED belongs to the worker. */
export const STATUS_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  PENDING_TRIAGE: [],
  TRIAGED: ["IN_PROGRESS", "RESOLVED"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: [],
};

// ---------- LLM JSON contracts ----------
export const TriageDecisionSchema = z.strictObject({
  department: DepartmentSchema,
  severity: SeveritySchema,
  sla_hours: z.number().int().positive().max(720),
  recommended_action: z.string().min(1).max(2000),
  cited_sop_ids: z.array(z.string().min(1)).max(10),
});
export type TriageDecision = z.infer<typeof TriageDecisionSchema>;

export const TriageLlmOutputSchema = z.strictObject({
  decision: TriageDecisionSchema,
  reasoning: z.string().min(1).max(3000),
});
export type TriageLlmOutput = z.infer<typeof TriageLlmOutputSchema>;

export const VisionAssessmentSchema = z.strictObject({
  severity: SeveritySchema,
  summary: z.string().min(1).max(1500),
  matches_description: z.boolean(),
});
export type VisionAssessment = z.infer<typeof VisionAssessmentSchema>;

// ---------- HTTP request contracts ----------
export const PresignRequestSchema = z.object({
  contentType: z.enum(PHOTO_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_PHOTO_BYTES),
});
export type PresignRequest = z.infer<typeof PresignRequestSchema>;

export const PHOTO_KEY_PATTERN = /^uploads\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export const CreateTicketSchema = z.object({
  title: z.string().trim().min(5, "Title needs at least 5 characters").max(120),
  description: z.string().trim().min(10, "Description needs at least 10 characters").max(2000),
  categoryHint: CategoryHintSchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  photoKey: z.string().regex(PHOTO_KEY_PATTERN).nullable().default(null),
});
export type CreateTicketRequest = z.input<typeof CreateTicketSchema>;

export const ListTicketsQuerySchema = z.object({
  status: TicketStatusSchema.optional(),
  severity: SeveritySchema.optional(),
});
export type ListTicketsQuery = z.infer<typeof ListTicketsQuerySchema>;

export const UpdateStatusSchema = z.object({ status: TicketStatusSchema });
export const TicketIdSchema = z.uuid();
export const TriageJobSchema = z.object({ ticketId: z.uuid() });
export type TriageJob = z.infer<typeof TriageJobSchema>;

// ---------- HTTP response contracts ----------
export const TicketSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string(),
  categoryHint: CategoryHintSchema,
  lat: z.number(),
  lng: z.number(),
  status: TicketStatusSchema,
  severity: SeveritySchema.nullable(),
  department: DepartmentSchema.nullable(),
  slaHours: z.number().nullable(),
  slaDeadline: z.string().nullable(),
  recommendedAction: z.string().nullable(),
  citedSopIds: z.array(z.string()),
  reasoning: z.string().nullable(),
  visionSummary: z.string().nullable(),
  triageMode: z.string().nullable(),
  triageError: z.string().nullable(),
  duplicateOf: z.uuid().nullable(),
  duplicateSimilarity: z.number().nullable(),
  duplicateDistanceM: z.number().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Ticket = z.infer<typeof TicketSchema>;

export interface SopRule {
  id: string;
  title: string;
  department: Department;
  baseSeverity: Severity;
  slaHours: number;
  content: string;
}

export interface TicketDetail {
  ticket: Ticket;
  photoUrl: string | null;
  parent: Ticket | null;
  duplicates: Ticket[];
  citedSops: SopRule[];
}

export interface PresignResponse { uploadUrl: string; photoKey: string }
export interface TicketListResponse { tickets: Ticket[] }
export interface ApiError { error: string; details?: unknown }
