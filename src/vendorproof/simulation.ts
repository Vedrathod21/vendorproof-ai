/**
 * What-If Compliance Simulation Engine.
 * Evaluates counterfactual scenarios directly through the real scoreClaim()
 * scoring engine so every simulated delta, band shift, and gate change is
 * reproducible and mathematically exact (zero fabricated projections).
 */

import { CLAIM_CATEGORIES } from "./frameworks";
import {
  EvidenceStatus,
  createId,
  type ClaimScore,
  type EvidenceArtifact,
  type VendorClaim,
} from "./models";
import { scoreClaim } from "./scoring";

export interface SimulationOptions {
  supplyMissingRequired: boolean;
  addIndependentAudit: boolean;
  removeRejectedFlags: boolean;
  expireAllEvidence: boolean;
}

export interface SimulationResult {
  baseline: ClaimScore;
  simulated: ClaimScore;
  scoreDelta: number;
  coverageDelta: number;
  bandChanged: boolean;
  gatesResolved: string[];
  gatesAdded: string[];
}

export function runWhatIfSimulation(
  claim: VendorClaim,
  options: SimulationOptions
): SimulationResult {
  const baseline = scoreClaim(claim);
  const cat = CLAIM_CATEGORIES[claim.claim_category];
  const nowIso = new Date().toISOString();

  let nextEvidence: EvidenceArtifact[] = claim.evidence.map((ev) => ({
    ...ev,
    metadata: { ...ev.metadata },
  }));

  if (options.removeRejectedFlags) {
    nextEvidence = nextEvidence.map((ev) =>
      ev.status === EvidenceStatus.REJECTED
        ? {
            ...ev,
            status: EvidenceStatus.TECHNICALLY_VERIFIED,
            rejection_reason: null,
          }
        : ev
    );
  }

  if (options.supplyMissingRequired) {
    const present = new Set(
      nextEvidence
        .filter((e) => e.status !== EvidenceStatus.REJECTED)
        .map((e) => e.evidence_type)
    );
    for (const reqType of cat?.required_evidence ?? []) {
      if (!present.has(reqType)) {
        nextEvidence.push({
          id: createId(),
          evidence_type: reqType,
          title: `[Simulated] ${reqType.replace(/_/g, " ")}`,
          uploaded_at: nowIso,
          status: EvidenceStatus.TECHNICALLY_VERIFIED,
          technical_score: 0.78,
          metadata: { simulated_scenario: true },
        });
      }
    }
  }

  if (options.addIndependentAudit) {
    const hasAudit = nextEvidence.some(
      (e) => e.evidence_type === "independent_audit"
    );
    if (!hasAudit) {
      nextEvidence.push({
        id: createId(),
        evidence_type: "independent_audit",
        title: "[Simulated] Independent Third-Party Lab Assessment",
        uploaded_at: nowIso,
        status: EvidenceStatus.VERIFIED,
        technical_score: 0.9,
        metadata: { simulated_scenario: true, independent_lab: true },
      });
    }
  }

  if (options.expireAllEvidence) {
    nextEvidence = nextEvidence.map((ev) => ({
      ...ev,
      expires_at: "2020-01-01",
    }));
  }

  const simulatedClaim: VendorClaim = {
    ...claim,
    evidence: nextEvidence,
  };

  const simulated = scoreClaim(simulatedClaim);
  const baseGates = new Set(baseline.gate_flags.map((g) => g.code));
  const simGates = new Set(simulated.gate_flags.map((g) => g.code));

  return {
    baseline,
    simulated,
    scoreDelta: Number((simulated.overall_score - baseline.overall_score).toFixed(1)),
    coverageDelta: simulated.evidence_coverage - baseline.evidence_coverage,
    bandChanged: simulated.decision_band !== baseline.decision_band,
    gatesResolved: Array.from(baseGates).filter((g) => !simGates.has(g)),
    gatesAdded: Array.from(simGates).filter((g) => !baseGates.has(g)),
  };
}
