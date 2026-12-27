/**
 * Data models for claims, evidence, scores, verification metadata, and reports.
 * Preserves backward compatibility with the original VendorProof AI schema while
 * adding honest verification provenance, mandatory gates, and expiry tracking.
 */

export enum EvidenceStatus {
  MISSING = "missing",
  UPLOADED = "uploaded",
  PROVIDED = "provided",
  PARTIAL = "partial",
  TECHNICALLY_VERIFIED = "technically_verified",
  VERIFIED = "verified",
  REJECTED = "rejected",
}

export enum ClaimStatus {
  DRAFT = "draft",
  SUBMITTED = "submitted",
  UNDER_REVIEW = "under_review",
  SCORED = "scored",
  ACCEPTED = "accepted",
  CONDITIONAL = "conditional",
  REJECTED = "rejected",
}

export type VerificationTier =
  | "real"
  | "heuristic"
  | "simulated"
  | "not_available";

export interface VerificationCheck {
  method: string;
  tier: VerificationTier;
  status: "pass" | "warning" | "fail" | "unavailable";
  summary: string;
  timestamp: string;
}

export interface EvidenceArtifact {
  id: string;
  evidence_type: string;
  title: string;
  description?: string | null;
  filename?: string | null;
  content_hash?: string | null; // SHA-256 hex digest (real Web Crypto)
  file_size_bytes?: number | null;
  uploaded_at: string; // ISO UTC timestamp
  expires_at?: string | null; // Optional ISO YYYY-MM-DD expiry date
  version?: string | null;
  source?: string | null;
  status: EvidenceStatus;
  rejection_reason?: string | null;
  reviewer_notes?: string | null;
  technical_score?: number | null; // 0-1 heuristic signal quality
  verification_checks?: VerificationCheck[];
  metadata: Record<string, unknown>;
}

export interface VendorClaim {
  id: string;
  vendor_name: string;
  product_or_service: string;
  claim_category: string; // key from CLAIM_CATEGORIES
  claim_statement: string;
  claimed_mechanisms: string[];
  frameworks_targeted: string[];
  submitted_at: string; // ISO UTC timestamp
  status: ClaimStatus;
  evidence: EvidenceArtifact[];
  notes?: string | null;
  review_due_date?: string | null;
}

export interface DimensionScore {
  dimension: string;
  weight: number;
  raw_score: number; // 0-1
  weighted_score: number;
  rationale: string;
  missing_items: string[];
}

export interface MandatoryGateFlag {
  code: string;
  severity: "critical" | "high";
  reason: string;
  capped_band: string;
}

export interface ClaimScore {
  claim_id: string;
  overall_score: number; // 0-100
  uncapped_band: string;
  decision_band: string; // "APPROVE" | "CONDITIONAL" | "REMEDIATE" | "REJECT"
  gate_flags: MandatoryGateFlag[];
  dimension_scores: DimensionScore[];
  evidence_coverage: number; // fraction of required evidence types validly present
  technical_feasibility_notes: string[];
  recommendations: string[];
  scored_at: string; // ISO UTC timestamp
  framework_alignment: {
    primary: string | null;
    eu_ai_act_art50: string[];
    decision_band: string;
  };
}

export interface EvidenceRequestItem {
  evidence_type: string;
  name: string;
  description: string;
  preferred_formats: string[];
  status: "provided" | "requested";
}

export interface EvidenceRequestPackage {
  claim_id: string;
  vendor: string;
  product: string;
  claim_category: string;
  claim_statement: string;
  required_items: EvidenceRequestItem[];
  missing_count: number;
  instructions: string;
}

export function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isEvidenceExpired(artifact: EvidenceArtifact): boolean {
  if (!artifact.expires_at) return false;
  const expiry = new Date(artifact.expires_at).getTime();
  if (Number.isNaN(expiry)) return false;
  return expiry < Date.now();
}

export function isAcceptedEvidenceStatus(status: EvidenceStatus): boolean {
  return (
    status === EvidenceStatus.UPLOADED ||
    status === EvidenceStatus.PROVIDED ||
    status === EvidenceStatus.PARTIAL ||
    status === EvidenceStatus.TECHNICALLY_VERIFIED ||
    status === EvidenceStatus.VERIFIED
  );
}
