/**
 * Data models for claims, evidence, scores and reports.
 * Ported directly from src/vendorproof/models.py.
 */

export enum EvidenceStatus {
  MISSING = "missing",
  PROVIDED = "provided",
  PARTIAL = "partial",
  REJECTED = "rejected",
  VERIFIED = "verified",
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

export interface EvidenceArtifact {
  id: string;
  evidence_type: string;
  title: string;
  description?: string | null;
  filename?: string | null;
  content_hash?: string | null;
  uploaded_at: string; // ISO UTC timestamp
  status: EvidenceStatus;
  reviewer_notes?: string | null;
  technical_score?: number | null; // 0-1 internal quality of this artifact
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
}

export interface DimensionScore {
  dimension: string;
  weight: number;
  raw_score: number; // 0-1
  weighted_score: number;
  rationale: string;
  missing_items: string[];
}

export interface ClaimScore {
  claim_id: string;
  overall_score: number; // 0-100
  decision_band: string; // "APPROVE" | "CONDITIONAL" | "REMEDIATE" | "REJECT"
  dimension_scores: DimensionScore[];
  evidence_coverage: number; // fraction of required evidence types present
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
