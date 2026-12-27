/**
 * Lightweight artifact validation helpers.
 * Ported directly from src/vendorproof/validation.py with detailed signal reporting.
 */

import { EvidenceStatus } from "./models";

export const ATTACK_TERM_CATEGORIES = [
  "paraphrase",
  "crop",
  "compress",
  "resize",
  "screenshot",
  "scrub",
  "spoof",
] as const;

export async function computeContentHash(content: Uint8Array): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buffer = content.slice().buffer;
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return "";
}

function decodeContentLower(content?: Uint8Array | null): string {
  if (!content || content.length === 0) return "";
  try {
    return new TextDecoder("utf-8", { fatal: false }).decode(content).toLowerCase();
  } catch {
    return "";
  }
}

export interface ArtifactValidationResult {
  status: EvidenceStatus;
  technical_score: number;
  notes: string[];
  matched_attack_terms: string[];
  acknowledges_limitations: boolean;
  c2pa_signal: boolean;
}

export function validateArtifact(
  evidenceType: string,
  filename?: string | null,
  content?: Uint8Array | null,
  claimedMechanisms?: string[]
): ArtifactValidationResult {
  const notes: string[] = [];
  let score = 0.5;
  let status = EvidenceStatus.PROVIDED;
  let matchedAttackTerms: string[] = [];
  let acknowledgesLimitations = false;

  if (!filename && (!content || content.length === 0)) {
    return {
      status: EvidenceStatus.MISSING,
      technical_score: 0.0,
      notes: ["No file or content supplied."],
      matched_attack_terms: [],
      acknowledges_limitations: false,
      c2pa_signal: false,
    };
  }

  const fname = (filename ?? "").toLowerCase();
  const claimed = (claimedMechanisms ?? []).map((m) => m.toLowerCase());
  const text = decodeContentLower(content);
  const c2paSignal =
    text.includes("c2pa") ||
    text.includes("contentcredentials") ||
    text.includes("claim_generator");

  if (content && content.length > 0) {
    score += 0.1;
    notes.push(
      `Content received (${content.length} bytes). SHA-256 available for integrity.`
    );
  }

  if (text.length > 0) {
    matchedAttackTerms = ATTACK_TERM_CATEGORIES.filter((t) => text.includes(t));
    acknowledgesLimitations =
      text.includes("limitation") ||
      text.includes("residual") ||
      text.includes("weakened");
  }

  if (evidenceType === "metadata_provenance_spec") {
    if ([".json", "c2pa", "manifest", "provenance"].some((x) => fname.includes(x))) {
      score += 0.25;
      notes.push("Filename suggests provenance / C2PA related artifact.");
    }
    if (
      content &&
      content.length > 0 &&
      (text.includes("c2pa") || text.includes("claim") || text.includes("assertion"))
    ) {
      score += 0.2;
      notes.push("Content contains C2PA-like keywords.");
    }
    if (claimed.some((m) => m.includes("c2pa"))) {
      score += 0.1;
    }
  } else if (evidenceType === "watermark_spec") {
    if (["watermark", "synthid", "marking", "spec"].some((x) => fname.includes(x))) {
      score += 0.2;
    }
    if (
      content &&
      content.length > 0 &&
      ["watermark", "imperceptible", "robust", "detection"].some((k) => text.includes(k))
    ) {
      score += 0.2;
      notes.push("Specification language consistent with watermarking claims.");
    }
  } else if (evidenceType === "robustness_test_report") {
    if (["test", "report", "robust", "eval", "attack"].some((x) => fname.includes(x))) {
      score += 0.15;
    }
    if (content && content.length > 0) {
      score += Math.min(matchedAttackTerms.length * 0.08, 0.35);
      notes.push(
        `Attack-related terms detected: ${matchedAttackTerms.length}/${ATTACK_TERM_CATEGORIES.length} categories.`
      );
      if (acknowledgesLimitations) {
        score += 0.1;
        notes.push(
          "Report acknowledges limitations – positive transparency signal."
        );
      }
    }
  } else if (evidenceType === "detection_api_or_tool") {
    if (["api", "detect", "tool", "openapi", "swagger"].some((x) => fname.includes(x))) {
      score += 0.2;
    }
    if (
      content &&
      content.length > 0 &&
      (text.includes("endpoint") || text.includes("detect"))
    ) {
      score += 0.15;
    }
  }

  score = Math.min(Math.max(score, 0.0), 1.0);
  if (score < 0.25) {
    status = EvidenceStatus.PARTIAL;
    notes.push("Low technical signal – treat as partial evidence.");
  } else if (score >= 0.75) {
    notes.push("Strong internal consistency signals for this artifact type.");
  }

  return {
    status,
    technical_score: Math.round(score * 1000) / 1000,
    notes,
    matched_attack_terms: matchedAttackTerms,
    acknowledges_limitations: acknowledgesLimitations,
    c2pa_signal: c2paSignal,
  };
}

export function simulateC2paCheck(content: Uint8Array) {
  const text = decodeContentLower(content);
  const hasSignal =
    text.includes("c2pa") ||
    text.includes("contentcredentials") ||
    text.includes("claim_generator");
  return {
    simulated: true,
    c2pa_signal_detected: hasSignal,
    note: "This is a heuristic simulation. Production systems must use a standards-compliant C2PA validator.",
  };
}

export interface DetectabilityNote {
  simulated: true;
  text_modality_flag: boolean;
  public_research_note: string;
  recommendation: string;
}

export function simulateWatermarkDetectability(
  claimStatement: string,
  mechanisms: string[]
): DetectabilityNote {
  const textRelated =
    mechanisms.some((m) => m.toLowerCase().includes("text")) ||
    claimStatement.toLowerCase().includes("text");
  return {
    simulated: true,
    text_modality_flag: textRelated,
    public_research_note:
      "Public research (incl. SynthID-Text and subsequent analyses) indicates that " +
      "text watermarks can be weakened by paraphrasing, translation and certain scrubbing attacks. " +
      "Image/video multi-layer approaches (metadata + imperceptible watermark) currently offer " +
      "stronger practical robustness profiles, though no method is absolute.",
    recommendation:
      "Require the vendor to publish residual risk and known attack success rates " +
      "rather than absolute 'undetectable removal' claims.",
  };
}
