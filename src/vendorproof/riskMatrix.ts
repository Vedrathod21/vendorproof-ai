/**
 * Portfolio Risk Intelligence Matrix & Evidence Freshness Analyzer.
 * Deterministically maps saved reviews onto a 3x3 Likelihood x Impact
 * residual risk matrix and computes live evidence freshness buckets.
 */

import { analyzeClaimStatement } from "./claimIntelligence";
import { EvidenceStatus, isEvidenceExpired } from "./models";
import type { SavedReview } from "./samples";

export type RiskLevel = "low" | "medium" | "high";

export interface RiskMatrixEntry {
  review_id: string;
  vendor_name: string;
  product_or_service: string;
  likelihood: RiskLevel;
  impact: RiskLevel;
  score: number;
  band: string;
  rationale: string;
}

export interface EvidenceFreshnessSummary {
  fresh: number;
  expiring_soon: number;
  expired: number;
  rejected: number;
  no_expiry: number;
  total: number;
}

export interface PortfolioRiskIntelligence {
  entries: RiskMatrixEntry[];
  grid: Record<RiskLevel, Record<RiskLevel, RiskMatrixEntry[]>>;
  freshness: EvidenceFreshnessSummary;
}

function classifyLikelihood(review: SavedReview): RiskLevel {
  const coverage = review.score.evidence_coverage;
  const gates = review.score.gate_flags?.length ?? 0;
  const rejected = review.claim.evidence.filter(
    (e) => e.status === EvidenceStatus.REJECTED
  ).length;
  const expired = review.claim.evidence.filter(
    (e) => e.status !== EvidenceStatus.REJECTED && isEvidenceExpired(e)
  ).length;

  if (coverage < 0.5 || gates >= 2 || rejected > 0 || expired > 1) {
    return "high";
  }
  if (coverage < 0.85 || gates === 1 || expired === 1) {
    return "medium";
  }
  return "low";
}

function classifyImpact(review: SavedReview): RiskLevel {
  const cat = review.claim.claim_category;
  const intel = analyzeClaimStatement(
    review.claim.claim_statement,
    review.claim.claimed_mechanisms
  );
  const hasHighClaimFlag = intel.findings.some((f) => f.severity === "high");

  if (
    cat === "genai_marking" ||
    cat === "deepfake_labelling" ||
    (cat === "interaction_disclosure" && hasHighClaimFlag)
  ) {
    return "high";
  }
  if (
    cat === "interaction_disclosure" ||
    cat === "ai_governance" ||
    cat === "third_party_risk" ||
    hasHighClaimFlag
  ) {
    return "medium";
  }
  return "low";
}

export function computePortfolioRiskIntelligence(
  reviews: SavedReview[],
  referenceDateIso?: string
): PortfolioRiskIntelligence {
  const now = referenceDateIso ? new Date(referenceDateIso) : new Date();
  const msInDay = 24 * 60 * 60 * 1000;

  const grid: Record<RiskLevel, Record<RiskLevel, RiskMatrixEntry[]>> = {
    high: { low: [], medium: [], high: [] },
    medium: { low: [], medium: [], high: [] },
    low: { low: [], medium: [], high: [] },
  };

  const entries: RiskMatrixEntry[] = reviews.map((r) => {
    const likelihood = classifyLikelihood(r);
    const impact = classifyImpact(r);
    const entry: RiskMatrixEntry = {
      review_id: r.id,
      vendor_name: r.claim.vendor_name,
      product_or_service: r.claim.product_or_service,
      likelihood,
      impact,
      score: r.score.overall_score,
      band: r.score.decision_band,
      rationale: `${Math.round(r.score.evidence_coverage * 100)}% coverage, ${r.score.gate_flags?.length ?? 0} active gate(s), category ${r.claim.claim_category}`,
    };
    grid[likelihood][impact].push(entry);
    return entry;
  });

  const freshness: EvidenceFreshnessSummary = {
    fresh: 0,
    expiring_soon: 0,
    expired: 0,
    rejected: 0,
    no_expiry: 0,
    total: 0,
  };

  for (const r of reviews) {
    for (const ev of r.claim.evidence) {
      freshness.total += 1;
      if (ev.status === EvidenceStatus.REJECTED) {
        freshness.rejected += 1;
        continue;
      }
      if (!ev.expires_at) {
        freshness.no_expiry += 1;
        continue;
      }
      const exp = new Date(`${ev.expires_at}T23:59:59Z`);
      const daysLeft = Math.floor((exp.getTime() - now.getTime()) / msInDay);
      if (daysLeft < 0) {
        freshness.expired += 1;
      } else if (daysLeft <= 30) {
        freshness.expiring_soon += 1;
      } else {
        freshness.fresh += 1;
      }
    }
  }

  return { entries, grid, freshness };
}
