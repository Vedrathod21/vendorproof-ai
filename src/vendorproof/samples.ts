import {
  ClaimStatus,
  EvidenceStatus,
  type ClaimScore,
  type EvidenceArtifact,
  type VendorClaim,
} from "./models";
import { scoreClaim } from "./scoring";

export interface SavedReview {
  id: string;
  claim: VendorClaim;
  score: ClaimScore;
  updated_at: string;
}

export interface SampleDossier {
  key: string;
  vendor_name: string;
  product_or_service: string;
  claim_category: string;
  claim_statement: string;
  claimed_mechanisms: string[];
  evidence_types_provided: string[];
  sample_technical_score: number;
  verified_types?: string[];
  independent_lab_types?: string[];
  note: string;
}

export const SAMPLE_DOSSIERS: SampleDossier[] = [
  {
    key: "novasynth",
    vendor_name: "NovaSynth Labs",
    product_or_service: "NovaGen Studio",
    claim_category: "genai_marking",
    claim_statement:
      "All synthetic image and video outputs are marked with C2PA Content Credentials and an imperceptible watermark. A free detection endpoint is provided.",
    claimed_mechanisms: [
      "C2PA metadata",
      "Imperceptible watermark (image)",
      "Detection API",
    ],
    evidence_types_provided: [
      "watermark_spec",
      "metadata_provenance_spec",
      "detection_api_or_tool",
      "robustness_test_report",
    ],
    sample_technical_score: 0.72,
    verified_types: ["metadata_provenance_spec"],
    note: "Full required evidence set with C2PA manifest and robustness report.",
  },
  {
    key: "echotext",
    vendor_name: "EchoText AI",
    product_or_service: "EchoWriter",
    claim_category: "genai_marking",
    claim_statement:
      "Our text model embeds a statistical watermark in every generation that is detectable by our proprietary detector.",
    claimed_mechanisms: ["SynthID-style text watermark"],
    evidence_types_provided: ["watermark_spec"],
    sample_technical_score: 0.52,
    note: "Partial evidence; highlights text-watermark paraphrase & translation residual risk.",
  },
  {
    key: "governai",
    vendor_name: "GovernAI Corp",
    product_or_service: "Enterprise AI Platform",
    claim_category: "ai_governance",
    claim_statement:
      "We operate an ISO 42001-aligned AI management system with documented risk and impact assessments for all production models.",
    claimed_mechanisms: [],
    evidence_types_provided: [
      "ai_policy",
      "risk_assessment_records",
      "impact_assessment",
      "supplier_controls",
    ],
    sample_technical_score: 0.72,
    note: "ISO/IEC 42001 governance claim with full core documentation supplied.",
  },
];

export const SAMPLE_ARTIFACTS: Array<{
  id: string;
  label: string;
  evidenceType: string;
  filename: string;
  content: string;
}> = [
  {
    id: "c2pa-manifest",
    label: "C2PA Provenance Manifest",
    evidenceType: "metadata_provenance_spec",
    filename: "novagen_c2pa_manifest.json",
    content: JSON.stringify(
      {
        claim_generator: "NovaSynth_C2PA_Signer/2.1",
        c2pa_version: "2.1",
        assertions: [
          {
            label: "c2pa.actions",
            data: { actions: [{ action: "c2pa.created", digitalSourceType: "trainedAlgorithmicMedia" }] },
          },
          {
            label: "stds.schema-org.CreativeWork",
            data: { author: "NovaSynth Labs", contentCredentials: true },
          },
        ],
        signature: "ES256 (X.509 timestamped trust chain)",
      },
      null,
      2
    ),
  },
  {
    id: "robustness-eval",
    label: "Robustness Test Excerpt",
    evidenceType: "robustness_test_report",
    filename: "robustness_eval_report.md",
    content: [
      "# Empirical Marking Robustness Evaluation",
      "",
      "Test matrix covers JPEG compress (Q50-Q90), crop (up to 40%), resize (0.5x-2x),",
      "screenshot recapture, and metadata scrub attacks on 12,000 image samples.",
      "",
      "Text modality testing evaluated paraphrase and translation chains.",
      "Known limitations: Heavy paraphrase and repeated scrubbing weaken detection recall.",
      "Residual false-negative risk for short text (<80 tokens) remains elevated.",
    ].join("\n"),
  },
  {
    id: "marketing-claim",
    label: "Minimal Marketing Statement",
    evidenceType: "watermark_spec",
    filename: "product_faq.txt",
    content:
      "Our AI platform complies with emerging regulations and uses proprietary safety techniques to identify outputs.",
  },
];

export function buildClaimFromSample(sample: SampleDossier): VendorClaim {
  const now = new Date().toISOString();
  const evidence: EvidenceArtifact[] = sample.evidence_types_provided.map(
    (et) => ({
      id: `sample-${sample.key}-${et}`,
      evidence_type: et,
      title: et.replaceAll("_", " "),
      filename: `${et}_sample.pdf`,
      uploaded_at: now,
      status: sample.verified_types?.includes(et)
        ? EvidenceStatus.VERIFIED
        : EvidenceStatus.PROVIDED,
      technical_score: sample.sample_technical_score,
      reviewer_notes: sample.note,
      metadata: sample.independent_lab_types?.includes(et)
        ? { independent_lab: true }
        : {},
    })
  );

  return {
    id: `sample-claim-${sample.key}`,
    vendor_name: sample.vendor_name,
    product_or_service: sample.product_or_service,
    claim_category: sample.claim_category,
    claim_statement: sample.claim_statement,
    claimed_mechanisms: [...sample.claimed_mechanisms],
    frameworks_targeted: [],
    submitted_at: now,
    status: ClaimStatus.SCORED,
    evidence,
  };
}

export function buildInitialRegistry(): SavedReview[] {
  return SAMPLE_DOSSIERS.map((sample) => {
    const claim = buildClaimFromSample(sample);
    const score = scoreClaim(claim);
    return {
      id: claim.id,
      claim,
      score,
      updated_at: score.scored_at,
    };
  });
}
