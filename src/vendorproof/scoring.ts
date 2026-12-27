/**
 * Claim-to-Proof scoring engine with fixed coverage calculation and mandatory decision gates.
 * Prevents high aggregate scores from overriding critical mandatory failures.
 */

import {
  type ClaimScore,
  type DimensionScore,
  type EvidenceRequestPackage,
  EvidenceStatus,
  isAcceptedEvidenceStatus,
  isEvidenceExpired,
  type MandatoryGateFlag,
  type VendorClaim,
} from "./models";
import { CLAIM_CATEGORIES, getEvidenceCatalog } from "./frameworks";
import { analyzeClaimStatement } from "./claimIntelligence";

export const DECISION_BANDS: Array<[number, string, string]> = [
  [
    85.0,
    "APPROVE",
    "Strong evidence coverage and technical depth. Suitable for approval with periodic re-verification.",
  ],
  [
    70.0,
    "CONDITIONAL",
    "Acceptable with compensating controls, scoped data tiers or time-bound remediation.",
  ],
  [
    50.0,
    "REMEDIATE",
    "Material gaps. Remediation required before production use.",
  ],
  [
    0.0,
    "REJECT",
    "Insufficient or non-credible evidence. Do not proceed without major additional proof.",
  ],
];

const BAND_ORDER = ["REJECT", "REMEDIATE", "CONDITIONAL", "APPROVE"];

export function bandForScore(score: number): [string, string] {
  for (const [threshold, band, desc] of DECISION_BANDS) {
    if (score >= threshold) {
      return [band, desc];
    }
  }
  const last = DECISION_BANDS[DECISION_BANDS.length - 1];
  return [last[1], last[2]];
}

function capBand(current: string, maxAllowed: string): string {
  const curIdx = BAND_ORDER.indexOf(current);
  const maxIdx = BAND_ORDER.indexOf(maxAllowed);
  if (curIdx === -1 || maxIdx === -1) return current;
  return BAND_ORDER[Math.min(curIdx, maxIdx)];
}

function scorePresence(
  claim: VendorClaim,
  required: string[]
): { coverage: number; missing: string[]; rationale: string } {
  const presentTypes = new Set(
    claim.evidence
      .filter((e) => isAcceptedEvidenceStatus(e.status) && !isEvidenceExpired(e))
      .map((e) => e.evidence_type)
  );
  const missing = required.filter((t) => !presentTypes.has(t));
  const coverage = 1.0 - missing.length / Math.max(required.length, 1);
  const rationale = `${required.length - missing.length}/${required.length} required non-expired evidence types validly present.`;
  return { coverage, missing, rationale };
}

function scoreTechnicalDepth(claim: VendorClaim): {
  raw: number;
  rationale: string;
} {
  const highValue = new Set([
    "watermark_spec",
    "metadata_provenance_spec",
    "robustness_test_report",
    "detection_api_or_tool",
  ]);
  const validEvidence = claim.evidence.filter(
    (e) => isAcceptedEvidenceStatus(e.status) && !isEvidenceExpired(e)
  );
  const present = new Set(validEvidence.map((e) => e.evidence_type));
  let depthHits = 0;
  for (const t of present) {
    if (highValue.has(t)) depthHits += 1;
  }
  const mechanismBonus = Math.min(claim.claimed_mechanisms.length * 0.08, 0.25);

  let base = Math.min(depthHits / 3.0, 1.0) * 0.75 + mechanismBonus;
  for (const e of validEvidence) {
    if (e.technical_score !== null && e.technical_score !== undefined) {
      base = Math.max(base, (base + e.technical_score) / 2);
    }
  }
  base = Math.min(base, 1.0);
  const rationale =
    `High-value technical artifacts present: ${depthHits}. ` +
    `Claimed mechanisms: ${claim.claimed_mechanisms.join(", ") || "none stated"}.`;
  return { raw: base, rationale };
}

function scoreRobustness(claim: VendorClaim): {
  raw: number;
  rationale: string;
  notes: string[];
} {
  const present = new Set(
    claim.evidence
      .filter((e) => isAcceptedEvidenceStatus(e.status) && !isEvidenceExpired(e))
      .map((e) => e.evidence_type)
  );
  const notes: string[] = [];
  let score: number;

  if (present.has("robustness_test_report")) {
    score = 0.85;
    notes.push(
      "Robustness test report supplied. Review for coverage of compression, cropping, paraphrasing and known attacks."
    );
  } else if (present.has("technical_feasibility_assessment")) {
    score = 0.55;
    notes.push(
      "Feasibility assessment present but full empirical robustness report missing."
    );
  } else {
    score = 0.15;
    notes.push(
      "No robustness or feasibility evidence. Critical gap for Art 50.2 'robust' requirement."
    );
  }

  if (
    claim.claimed_mechanisms.some((m) => m.toLowerCase().includes("text")) ||
    claim.claim_statement.toLowerCase().includes("text")
  ) {
    notes.push(
      "Text watermarking remains technically contested (paraphrase/translation attacks). " +
        "Score reflects residual uncertainty even with vendor claims."
    );
    score *= 0.85;
  }

  return {
    raw: score,
    rationale:
      "Empirical robustness evidence evaluated against known limitations of genAI marking.",
    notes,
  };
}

function scoreInteroperability(claim: VendorClaim): {
  raw: number;
  rationale: string;
} {
  const present = new Set(
    claim.evidence
      .filter((e) => isAcceptedEvidenceStatus(e.status) && !isEvidenceExpired(e))
      .map((e) => e.evidence_type)
  );
  const mechanisms = claim.claimed_mechanisms.map((m) => m.toLowerCase());
  let score = 0.2;
  if (
    present.has("metadata_provenance_spec") ||
    mechanisms.some((m) => m.includes("c2pa"))
  ) {
    score += 0.4;
  }
  if (present.has("interoperability_statement")) {
    score += 0.3;
  }
  if (present.has("detection_api_or_tool")) {
    score += 0.1;
  }
  score = Math.min(score, 1.0);
  return {
    raw: score,
    rationale:
      "Interoperability assessed via C2PA/metadata presence, explicit statements and detection tooling.",
  };
}

function scoreIndependentValidation(claim: VendorClaim): {
  raw: number;
  rationale: string;
} {
  let score = 0.1;
  for (const e of claim.evidence) {
    if (!isAcceptedEvidenceStatus(e.status) || isEvidenceExpired(e)) continue;
    if (e.status === EvidenceStatus.VERIFIED) {
      score = Math.max(score, 0.7);
    } else if (e.status === EvidenceStatus.TECHNICALLY_VERIFIED) {
      score = Math.max(score, 0.55);
    }
    if (
      (e.title ?? "").toLowerCase().includes("audit") ||
      (e.description ?? "").toLowerCase().includes("independent")
    ) {
      score = Math.max(score, 0.6);
    }
    if (e.metadata && Boolean(e.metadata.independent_lab)) {
      score = Math.max(score, 0.8);
    }
  }
  return {
    raw: Math.min(score, 1.0),
    rationale:
      "Independent verification signals (verified status, independent lab, formal audit) evaluated.",
  };
}

const GENERIC_DIMENSIONS = [
  "clarity",
  "consistency",
  "user_testing",
  "visibility",
  "process",
  "exceptions_handling",
  "scope_clarity",
  "currency",
  "third_party_coverage",
  "completeness",
  "contractual_binding",
  "monitoring",
];

export function scoreClaim(claim: VendorClaim): ClaimScore {
  const cat = CLAIM_CATEGORIES[claim.claim_category];
  const required = cat ? cat.required_evidence : [];
  const weights: Record<string, number> = cat
    ? cat.scoring_weights
    : { presence: 1.0 };

  const dimensions: DimensionScore[] = [];
  const techNotes: string[] = [];
  const recommendations: string[] = [];
  const gateFlags: MandatoryGateFlag[] = [];

  if ("presence" in weights) {
    const { coverage, missing, rationale } = scorePresence(claim, required);
    dimensions.push({
      dimension: "presence",
      weight: weights.presence,
      raw_score: coverage,
      weighted_score: coverage * weights.presence,
      rationale,
      missing_items: missing,
    });
    if (missing.length > 0) {
      recommendations.push(
        `Request the following missing or expired evidence: ${missing.join(", ")}.`
      );
    }
  }

  if ("technical_depth" in weights) {
    const { raw, rationale } = scoreTechnicalDepth(claim);
    dimensions.push({
      dimension: "technical_depth",
      weight: weights.technical_depth,
      raw_score: raw,
      weighted_score: raw * weights.technical_depth,
      rationale,
      missing_items: [],
    });
    if (raw < 0.5) {
      recommendations.push(
        "Strengthen technical specification of marking methods and detection capability."
      );
    }
  }

  if ("robustness_evidence" in weights) {
    const { raw, rationale, notes } = scoreRobustness(claim);
    techNotes.push(...notes);
    dimensions.push({
      dimension: "robustness_evidence",
      weight: weights.robustness_evidence,
      raw_score: raw,
      weighted_score: raw * weights.robustness_evidence,
      rationale,
      missing_items: [],
    });
    if (raw < 0.6) {
      recommendations.push(
        "Provide empirical robustness test results covering compression, cropping, paraphrasing and known removal attacks. State residual limitations clearly."
      );
    }
  }

  if ("interoperability" in weights) {
    const { raw, rationale } = scoreInteroperability(claim);
    dimensions.push({
      dimension: "interoperability",
      weight: weights.interoperability,
      raw_score: raw,
      weighted_score: raw * weights.interoperability,
      rationale,
      missing_items: [],
    });
  }

  if ("independent_validation" in weights) {
    const { raw, rationale } = scoreIndependentValidation(claim);
    dimensions.push({
      dimension: "independent_validation",
      weight: weights.independent_validation,
      raw_score: raw,
      weighted_score: raw * weights.independent_validation,
      rationale,
      missing_items: [],
    });
    if (raw < 0.4) {
      recommendations.push(
        "Seek independent laboratory or third-party validation of marking/detection claims where feasible."
      );
    }
  }

  for (const dimKey of GENERIC_DIMENSIONS) {
    if (dimKey in weights) {
      const { coverage, missing } = scorePresence(claim, required);
      const raw = coverage * 0.9;
      dimensions.push({
        dimension: dimKey,
        weight: weights[dimKey],
        raw_score: raw,
        weighted_score: raw * weights[dimKey],
        rationale: `Heuristic score for ${dimKey} based on valid evidence coverage.`,
        missing_items: missing,
      });
    }
  }

  const totalWeight = dimensions.reduce((sum, d) => sum + d.weight, 0) || 1.0;
  const overall01 =
    dimensions.reduce((sum, d) => sum + d.weighted_score, 0) / totalWeight;
  const overallScore = Math.round(overall01 * 100 * 10) / 10;

  const [uncappedBand, uncappedDesc] = bandForScore(overallScore);
  let effectiveBand = uncappedBand;

  // Mandatory Gate 1: Rejected required evidence caps decision to REMEDIATE
  const rejectedRequired = claim.evidence.filter(
    (e) =>
      e.status === EvidenceStatus.REJECTED &&
      required.includes(e.evidence_type)
  );
  if (rejectedRequired.length > 0) {
    gateFlags.push({
      code: "GATE_REJECTED_REQUIRED_EVIDENCE",
      severity: "critical",
      reason: `Rejected required artifact(s): ${rejectedRequired.map((e) => e.evidence_type).join(", ")}. Aggregate score cannot override rejected mandatory proof.`,
      capped_band: "REMEDIATE",
    });
    effectiveBand = capBand(effectiveBand, "REMEDIATE");
  }

  // Mandatory Gate 2: Missing robustness report on genai_marking caps APPROVE -> CONDITIONAL
  if (claim.claim_category === "genai_marking") {
    const hasValidRobustness = claim.evidence.some(
      (e) =>
        e.evidence_type === "robustness_test_report" &&
        isAcceptedEvidenceStatus(e.status) &&
        !isEvidenceExpired(e)
    );
    if (!hasValidRobustness) {
      gateFlags.push({
        code: "GATE_MISSING_ROBUSTNESS_PROOF",
        severity: "high",
        reason:
          "Missing valid robustness test report for EU AI Act Art. 50.2 marking claim. Decision capped below APPROVE.",
        capped_band: "CONDITIONAL",
      });
      effectiveBand = capBand(effectiveBand, "CONDITIONAL");
    }
  }

  // Mandatory Gate 3: Absolute/unqualified claim language requires independent verification
  const intel = analyzeClaimStatement(
    claim.claim_statement,
    claim.claimed_mechanisms
  );
  const hasAbsoluteClaim = intel.findings.some(
    (f) => f.kind === "absolute_claim"
  );
  const hasIndependentProof = claim.evidence.some(
    (e) =>
      isAcceptedEvidenceStatus(e.status) &&
      !isEvidenceExpired(e) &&
      (e.status === EvidenceStatus.VERIFIED || Boolean(e.metadata?.independent_lab))
  );
  if (hasAbsoluteClaim && !hasIndependentProof) {
    gateFlags.push({
      code: "GATE_UNVERIFIED_ABSOLUTE_CLAIM",
      severity: "high",
      reason:
        "Claim contains absolute guarantee wording without independently verified evidence. Decision capped below APPROVE.",
      capped_band: "CONDITIONAL",
    });
    effectiveBand = capBand(effectiveBand, "CONDITIONAL");
  }

  const effectiveDesc =
    DECISION_BANDS.find(([, b]) => b === effectiveBand)?.[2] ?? uncappedDesc;
  recommendations.push(effectiveDesc);

  // Accurate evidence coverage: only accepted, non-expired required artifacts count
  let evidenceCoverage = 0.0;
  if (required.length > 0) {
    const validPresent = new Set(
      claim.evidence
        .filter((e) => isAcceptedEvidenceStatus(e.status) && !isEvidenceExpired(e))
        .map((e) => e.evidence_type)
    );
    const hits = required.filter((r) => validPresent.has(r)).length;
    evidenceCoverage = hits / required.length;
  }

  return {
    claim_id: claim.id,
    overall_score: overallScore,
    uncapped_band: uncappedBand,
    decision_band: effectiveBand,
    gate_flags: gateFlags,
    dimension_scores: dimensions,
    evidence_coverage: Math.round(evidenceCoverage * 1000) / 1000,
    technical_feasibility_notes: techNotes,
    recommendations,
    scored_at: new Date().toISOString(),
    framework_alignment: {
      primary: cat ? cat.primary_framework : null,
      eu_ai_act_art50: cat?.art50_codes ? [...cat.art50_codes] : [],
      decision_band: effectiveBand,
    },
  };
}

export function generateEvidenceRequest(
  claim: VendorClaim
): EvidenceRequestPackage {
  const cat = CLAIM_CATEGORIES[claim.claim_category];
  const required = cat?.required_evidence ?? [];
  const catalog = getEvidenceCatalog();

  const present = new Set(
    claim.evidence
      .filter((e) => isAcceptedEvidenceStatus(e.status) && !isEvidenceExpired(e))
      .map((e) => e.evidence_type)
  );
  const missing = required.filter((t) => !present.has(t));

  const items = required.map((t) => {
    const info = catalog[t] ?? {
      name: t,
      description: "",
      preferred_formats: [],
    };
    return {
      evidence_type: t,
      name: info.name,
      description: info.description,
      preferred_formats: info.preferred_formats,
      status: (present.has(t) ? "provided" : "requested") as
        | "provided"
        | "requested",
    };
  });

  return {
    claim_id: claim.id,
    vendor: claim.vendor_name,
    product: claim.product_or_service,
    claim_category: claim.claim_category,
    claim_statement: claim.claim_statement,
    required_items: items,
    missing_count: missing.length,
    instructions:
      "Please upload the artifacts listed as 'requested'. " +
      "For marking claims, prioritise: (1) technical specification of the marking method, " +
      "(2) provenance metadata approach (e.g. C2PA), (3) detection capability, " +
      "(4) empirical robustness test report that states limitations. " +
      "All claims are evaluated against EU AI Act Article 50, NIST AI RMF and ISO/IEC 42001 expectations.",
  };
}
