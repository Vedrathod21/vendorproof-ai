/**
 * Automated Gap Analysis & Remediation Engine.
 * Generates traceable remediation tasks from missing, rejected, or expired evidence
 * and flagged claim risks, persisted in localStorage.
 */

import { CLAIM_CATEGORIES, getEvidenceCatalog } from "./frameworks";
import { analyzeClaimStatement } from "./claimIntelligence";
import { createId, EvidenceStatus, isEvidenceExpired } from "./models";
import type { SavedReview } from "./samples";

export type RemediationSeverity = "critical" | "high" | "medium" | "low";
export type RemediationStatus = "open" | "in_progress" | "blocked" | "resolved";

export interface RemediationTask {
  id: string;
  claim_id: string;
  vendor_name: string;
  product_or_service: string;
  gap_key: string; // deterministic deduplication key
  title: string;
  description: string;
  severity: RemediationSeverity;
  related_requirement: string;
  recommended_evidence: string;
  owner: string;
  due_date: string; // YYYY-MM-DD
  status: RemediationStatus;
  comments: string;
  created_at: string;
  updated_at: string;
}

const STORAGE_KEY = "vendorproof_ai_remediation_v1";

function defaultDueDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

export function deriveGapsForReview(review: SavedReview): RemediationTask[] {
  const catalog = getEvidenceCatalog();
  const cat = CLAIM_CATEGORIES[review.claim.claim_category];
  const required = cat?.required_evidence ?? [];
  const primaryRef = cat?.art50_codes?.length
    ? `EU AI Act Art. ${cat.art50_codes.join(", ")}`
    : cat?.primary_framework ?? "Governance baseline";

  const now = new Date().toISOString();
  const tasks: RemediationTask[] = [];

  for (const reqType of required) {
    const info = catalog[reqType];
    const match = review.claim.evidence.find(
      (e) => e.evidence_type === reqType
    );

    if (!match) {
      tasks.push({
        id: createId(),
        claim_id: review.claim.id,
        vendor_name: review.claim.vendor_name,
        product_or_service: review.claim.product_or_service,
        gap_key: `${review.claim.id}:missing:${reqType}`,
        title: `Supply missing ${info?.name ?? reqType}`,
        description:
          info?.description ??
          `Required artifact '${reqType}' has not been provided.`,
        severity:
          reqType === "robustness_test_report" ? "critical" : "high",
        related_requirement: primaryRef,
        recommended_evidence: `${reqType} (${info?.preferred_formats.join(", ") ?? "PDF"})`,
        owner: "Vendor Compliance Team",
        due_date: defaultDueDate(reqType === "robustness_test_report" ? 14 : 21),
        status: "open",
        comments: "",
        created_at: now,
        updated_at: now,
      });
    } else if (match.status === EvidenceStatus.REJECTED) {
      tasks.push({
        id: createId(),
        claim_id: review.claim.id,
        vendor_name: review.claim.vendor_name,
        product_or_service: review.claim.product_or_service,
        gap_key: `${review.claim.id}:rejected:${reqType}`,
        title: `Resubmit rejected ${info?.name ?? reqType}`,
        description:
          match.rejection_reason ||
          `Previously uploaded artifact '${match.filename ?? reqType}' was rejected during review.`,
        severity: "critical",
        related_requirement: primaryRef,
        recommended_evidence: `Revised ${reqType} addressing reviewer feedback`,
        owner: "Vendor Security Lead",
        due_date: defaultDueDate(10),
        status: "open",
        comments: "",
        created_at: now,
        updated_at: now,
      });
    } else if (isEvidenceExpired(match)) {
      tasks.push({
        id: createId(),
        claim_id: review.claim.id,
        vendor_name: review.claim.vendor_name,
        product_or_service: review.claim.product_or_service,
        gap_key: `${review.claim.id}:expired:${reqType}`,
        title: `Refresh expired ${info?.name ?? reqType}`,
        description: `Artifact expired on ${match.expires_at}. Current proof is required to maintain scoring validity.`,
        severity: "high",
        related_requirement: primaryRef,
        recommended_evidence: `Renewed ${reqType}`,
        owner: "Vendor Compliance Team",
        due_date: defaultDueDate(14),
        status: "open",
        comments: "",
        created_at: now,
        updated_at: now,
      });
    }
  }

  // Flag high-severity claim intelligence findings
  const intel = analyzeClaimStatement(
    review.claim.claim_statement,
    review.claim.claimed_mechanisms
  );
  for (const finding of intel.findings) {
    if (finding.severity === "high" && finding.kind === "absolute_claim") {
      tasks.push({
        id: createId(),
        claim_id: review.claim.id,
        vendor_name: review.claim.vendor_name,
        product_or_service: review.claim.product_or_service,
        gap_key: `${review.claim.id}:claim:${finding.id}`,
        title: `Substantiate or qualify "${finding.matched_phrase}"`,
        description: `${finding.explanation} Question: ${finding.question}`,
        severity: "high",
        related_requirement: primaryRef,
        recommended_evidence: "Empirical test report or scoped claim amendment",
        owner: "Technical Reviewer",
        due_date: defaultDueDate(14),
        status: "open",
        comments: "",
        created_at: now,
        updated_at: now,
      });
    }
  }

  return tasks;
}

export function loadRemediationTasks(
  initialRegistry: SavedReview[]
): RemediationTask[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as RemediationTask[];
    }
  } catch {
    // Fall through to derivation
  }
  const derived = initialRegistry.flatMap((r) => deriveGapsForReview(r));
  saveRemediationTasks(derived);
  return derived;
}

export function saveRemediationTasks(tasks: RemediationTask[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors
  }
}
