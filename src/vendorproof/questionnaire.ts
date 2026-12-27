/**
 * Intelligent Vendor Questionnaire Engine.
 * Deterministically derives targeted, conditional, and mandatory due-diligence
 * questions from a vendor claim's category, frameworks, missing/expired/rejected
 * evidence, mandatory decision gates, and claim-intelligence linguistic flags.
 *
 * Responses are persisted locally in localStorage for reviewer tracking.
 */

import { analyzeClaimStatement } from "./claimIntelligence";
import { CLAIM_CATEGORIES, getEvidenceCatalog } from "./frameworks";
import {
  EvidenceStatus,
  isAcceptedEvidenceStatus,
  isEvidenceExpired,
  type ClaimScore,
  type VendorClaim,
} from "./models";

export type QuestionSection =
  | "Evidence Gap"
  | "Technical Verification"
  | "Claim Integrity"
  | "Framework Governance"
  | "Residual Risk";

export type QuestionResponseStatus =
  | "pending"
  | "answered"
  | "insufficient"
  | "waived";

export interface QuestionnaireItem {
  id: string;
  section: QuestionSection;
  mandatory: boolean;
  question: string;
  rationale: string;
  requested_evidence: string | null;
  reference: string;
}

export interface QuestionnaireResponse {
  status: QuestionResponseStatus;
  answer_note: string;
  updated_at: string;
}

export interface VendorQuestionnaire {
  claim_id: string;
  vendor_name: string;
  product_or_service: string;
  generated_at: string;
  items: QuestionnaireItem[];
}

const STORAGE_KEY = "vendorproof_ai_questionnaire_responses_v1";

export function generateVendorQuestionnaire(
  claim: VendorClaim,
  score: ClaimScore
): VendorQuestionnaire {
  const catalog = getEvidenceCatalog();
  const cat = CLAIM_CATEGORIES[claim.claim_category];
  const primaryFramework = cat?.primary_framework ?? "EU AI Act Art. 50";
  const intel = analyzeClaimStatement(
    claim.claim_statement,
    claim.claimed_mechanisms
  );
  const items: QuestionnaireItem[] = [];
  const seenIds = new Set<string>();

  const pushItem = (item: QuestionnaireItem) => {
    if (seenIds.has(item.id)) return;
    seenIds.add(item.id);
    items.push(item);
  };

  // 1. Mandatory missing / expired / rejected evidence questions
  const acceptedTypes = new Set(
    claim.evidence
      .filter((e) => isAcceptedEvidenceStatus(e.status) && !isEvidenceExpired(e))
      .map((e) => e.evidence_type)
  );
  const rejectedByType = new Map(
    claim.evidence
      .filter((e) => e.status === EvidenceStatus.REJECTED)
      .map((e) => [
        e.evidence_type,
        e.rejection_reason || e.reviewer_notes || "Rejected during review",
      ])
  );
  const expiredTypes = new Set(
    claim.evidence
      .filter((e) => isAcceptedEvidenceStatus(e.status) && isEvidenceExpired(e))
      .map((e) => e.evidence_type)
  );

  for (const reqType of cat?.required_evidence ?? []) {
    if (acceptedTypes.has(reqType)) continue;
    const def = catalog[reqType];
    const label = def?.name ?? reqType;
    const rejectedNote = rejectedByType.get(reqType);
    const isExpired = expiredTypes.has(reqType);

    pushItem({
      id: `ev_${reqType}`,
      section: "Evidence Gap",
      mandatory: true,
      question: rejectedNote
        ? `Your previously submitted "${label}" artifact was rejected (${rejectedNote}). Please provide a revised artifact addressing the deficiency and specify its version and effective date.`
        : isExpired
        ? `Your submitted "${label}" artifact has expired. Please supply the renewed current version along with a summary of material changes since the prior revision.`
        : `Please provide current primary evidence for "${label}" (${reqType}). Preferred formats: ${(def?.preferred_formats ?? ["pdf", "json"]).join(", ")}.`,
      rationale: def?.description ?? "Required baseline evidence for this claim category.",
      requested_evidence: reqType,
      reference: primaryFramework,
    });
  }

  // 2. Claim-intelligence linguistic & feasibility questions
  intel.findings.forEach((finding, idx) => {
    pushItem({
      id: `claim_${finding.kind}_${idx}`,
      section: "Claim Integrity",
      mandatory: finding.severity === "high",
      question: finding.question,
      rationale: `Triggered by ${finding.kind.replace(/_/g, " ")} ("${finding.matched_phrase}"): ${finding.explanation}`,
      requested_evidence:
        finding.kind === "feasibility_concern"
          ? "technical_feasibility_assessment"
          : finding.kind === "absolute_claim"
          ? "robustness_test_report"
          : null,
      reference: "Claim Traceability",
    });
  });

  // 3. Technical verification questions tailored to claimed mechanisms
  const mechLower = claim.claimed_mechanisms.map((m) => m.toLowerCase());
  if (
    mechLower.some((m) => m.includes("c2pa") || m.includes("metadata")) ||
    claim.claim_category === "genai_marking"
  ) {
    pushItem({
      id: "tech_c2pa_trust",
      section: "Technical Verification",
      mandatory: true,
      question:
        "Provide the X.509 signing certificate issuer, C2PA manifest version, trust-list membership status, and documented behavior when downstream platforms strip metadata.",
      rationale:
        "Structural container inspection alone cannot establish cryptographic provenance trust or survive re-encoding.",
      requested_evidence: "metadata_provenance_spec",
      reference: "EU AI Act Art. 50.2 / C2PA Spec",
    });
  }

  if (
    mechLower.some((m) => m.includes("watermark") || m.includes("synthid")) ||
    claim.claim_category === "genai_marking"
  ) {
    pushItem({
      id: "tech_wm_attacks",
      section: "Technical Verification",
      mandatory: true,
      question:
        "Supply precision/recall and false-positive rates across real-world transformations (recompression, cropping, screenshots, paraphrasing, translation) and specify minimum content length required for reliable detection.",
      rationale:
        "Watermarking obligations require measurable durability evidence and transparent failure-mode disclosure.",
      requested_evidence: "robustness_test_report",
      reference: "EU AI Act Art. 50.2 / NIST MEASURE",
    });
  }

  // 4. Framework governance & accountability questions
  for (const fw of claim.frameworks_targeted) {
    if (fw.includes("ISO")) {
      pushItem({
        id: "fw_iso_42001",
        section: "Framework Governance",
        mandatory: false,
        question:
          "Confirm whether the stated AI governance controls fall inside an audited ISO/IEC 42001:2023 Statement of Applicability (SoA) or internal policy only, and provide the certificate scope and surveillance audit date.",
        rationale: "Distinguishes third-party certification from voluntary internal policies.",
        requested_evidence: "audit_report",
        reference: "ISO/IEC 42001:2023",
      });
    } else if (fw.includes("NIST")) {
      pushItem({
        id: "fw_nist_rmf",
        section: "Framework Governance",
        mandatory: false,
        question:
          "How are transparency risks tracked across NIST AI RMF GOVERN, MAP, MEASURE, and MANAGE functions, and what escalation thresholds trigger suspension or model rollback?",
        rationale: "Verifies operational governance beyond point-in-time disclosures.",
        requested_evidence: "governance_policy",
        reference: "NIST AI RMF 1.0",
      });
    }
  }

  // 5. Decision gate residual-risk follow-up
  if (score.gate_flags.length > 0) {
    pushItem({
      id: "risk_gate_remediation",
      section: "Residual Risk",
      mandatory: true,
      question:
        "Propose compensating controls, interim buyer disclosures, and a time-bound remediation schedule for the active mandatory gate conditions flagged in this review.",
      rationale: `Active gates (${score.gate_flags.map((g) => g.code).join(", ")}) cap the approval band at ${score.decision_band}.`,
      requested_evidence: "gap_analysis",
      reference: "Decision Gate Policy",
    });
  }

  return {
    claim_id: claim.id,
    vendor_name: claim.vendor_name || "Unnamed Vendor",
    product_or_service: claim.product_or_service || "AI Product",
    generated_at: new Date().toISOString(),
    items,
  };
}

export function loadQuestionnaireResponses(): Record<
  string,
  Record<string, QuestionnaireResponse>
> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, Record<string, QuestionnaireResponse>>)
      : {};
  } catch {
    return {};
  }
}

export function saveQuestionnaireResponses(
  data: Record<string, Record<string, QuestionnaireResponse>>
): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function renderQuestionnaireMarkdown(
  q: VendorQuestionnaire,
  responses: Record<string, QuestionnaireResponse> = {}
): string {
  const lines = [
    `# Vendor Due-Diligence Questionnaire — ${q.vendor_name}`,
    "",
    `**Product / Service:** ${q.product_or_service}  `,
    `**Generated:** ${q.generated_at.replace("T", " ").slice(0, 19)} UTC  `,
    `**Total Questions:** ${q.items.length} (${q.items.filter((i) => i.mandatory).length} mandatory)`,
    "",
    "---",
    "",
  ];

  q.items.forEach((item, idx) => {
    const resp = responses[item.id];
    const badge = item.mandatory ? "MANDATORY" : "OPTIONAL";
    const status = resp?.status?.toUpperCase() ?? "PENDING";
    lines.push(
      `### ${idx + 1}. [${badge}] ${item.section} — ${status}`,
      "",
      `${item.question}`,
      "",
      `- **Rationale:** ${item.rationale}`,
      `- **Reference:** ${item.reference}${item.requested_evidence ? ` · Requested artifact: \`${item.requested_evidence}\`` : ""}`,
      resp?.answer_note ? `- **Response / Note:** ${resp.answer_note}` : "- **Response / Note:** _Pending vendor submission_",
      ""
    );
  });

  lines.push(
    "---",
    "_Generated by VendorProof AI (Cloud Dynasty). Questionnaires support buyer due diligence and do not constitute legal advice or certification._"
  );
  return lines.join("\n");
}
