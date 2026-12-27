import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  CLAIM_CATEGORIES,
  ClaimStatus,
  EvidenceStatus,
  SAMPLE_DOSSIERS,
  analyzeClaimStatement,
  computeContentHash,
  createId,
  exportDocxReport,
  exportPdfReport,
  generateEvidenceRequest,
  getEvidenceCatalog,
  renderHtmlReport,
  renderMarkdownReport,
  scoreClaim,
  simulateWatermarkDetectability,
  validateArtifact,
  type AuditEventType,
  type EvidenceArtifact,
  type SampleDossier,
  type SavedReview,
  type VendorClaim,
} from "../vendorproof";
import {
  bandSubtleBorder,
  bandTextColor,
  downloadTextFile,
  formatFrameworkLabel,
} from "./ui";

const MECHANISM_OPTIONS = [
  "C2PA metadata",
  "Imperceptible watermark (image)",
  "SynthID-style text watermark",
  "Visible label / disclosure",
  "Detection API",
  "Human review process",
  "Other",
];

const OPTIONAL_EVIDENCE_BY_CATEGORY: Record<string, string[]> = {
  genai_marking: [
    "interoperability_statement",
    "technical_feasibility_assessment",
    "code_of_practice_commitment",
    "gap_analysis",
  ],
  interaction_disclosure: ["user_testing_report", "gap_analysis"],
  deepfake_labelling: ["human_review_process", "gap_analysis"],
  ai_governance: ["code_of_practice_commitment", "gap_analysis"],
  third_party_risk: ["supplier_controls", "gap_analysis"],
};

const TARGET_FRAMEWORKS = [
  "EU AI Act Art. 50",
  "NIST AI RMF 1.0",
  "ISO/IEC 42001:2023",
];

interface ArtifactDraft {
  attached: boolean;
  title: string;
  filename: string | null;
  contentHash: string | null;
  contentBytes: Uint8Array | null;
  pastedText: string;
  expiresAt: string;
  rejectionReason: string;
  status: EvidenceStatus;
  technicalScore: number | null;
  notes: string[];
  independentLab: boolean;
  c2paSignal: boolean;
  matchedAttackTerms: string[];
}

interface ClaimReviewViewProps {
  activeClaim: VendorClaim;
  registry: SavedReview[];
  onSaveReview: (claim: VendorClaim) => void;
  onOpenRequestView: (claim: VendorClaim) => void;
  onLoadSample: (sample: SampleDossier) => void;
  onResetBlank: () => void;
  onLogAudit: (
    event_type: AuditEventType,
    target_id: string,
    target_label: string,
    summary: string
  ) => void;
}

function buildInitialDrafts(
  claim: VendorClaim,
  catalog: Record<string, { name: string }>
): Record<string, ArtifactDraft> {
  const map: Record<string, ArtifactDraft> = {};
  for (const e of claim.evidence) {
    map[e.evidence_type] = {
      attached: true,
      title: e.title || catalog[e.evidence_type]?.name || e.evidence_type,
      filename: e.filename ?? null,
      contentHash: e.content_hash ?? null,
      contentBytes: null,
      pastedText: "",
      expiresAt: e.expires_at ?? "",
      rejectionReason: e.rejection_reason ?? "",
      status: e.status,
      technicalScore: e.technical_score ?? null,
      notes: e.reviewer_notes ? [e.reviewer_notes] : [],
      independentLab: Boolean(e.metadata?.independent_lab),
      c2paSignal: false,
      matchedAttackTerms: [],
    };
  }
  return map;
}

export function ClaimReviewView({
  activeClaim,
  registry,
  onSaveReview,
  onOpenRequestView,
  onLoadSample,
  onResetBlank,
  onLogAudit,
}: ClaimReviewViewProps) {
  const catalog = useMemo(() => getEvidenceCatalog(), []);
  const categoryKeys = useMemo(() => Object.keys(CLAIM_CATEGORIES), []);

  const [claimId, setClaimId] = useState(activeClaim.id);
  const [vendorName, setVendorName] = useState(activeClaim.vendor_name);
  const [product, setProduct] = useState(activeClaim.product_or_service);
  const [category, setCategory] = useState(activeClaim.claim_category);
  const [claimStatement, setClaimStatement] = useState(
    activeClaim.claim_statement
  );
  const [mechanisms, setMechanisms] = useState<string[]>(
    activeClaim.claimed_mechanisms
  );
  const [frameworksTargeted, setFrameworksTargeted] = useState<string[]>(
    activeClaim.frameworks_targeted.length > 0
      ? activeClaim.frameworks_targeted
      : ["EU AI Act Art. 50"]
  );
  const [drafts, setDrafts] = useState<Record<string, ArtifactDraft>>(() =>
    buildInitialDrafts(activeClaim, catalog)
  );
  const [expandedType, setExpandedType] = useState<string | null>(
    CLAIM_CATEGORIES[activeClaim.claim_category]?.required_evidence[0] ?? null
  );
  const [showOptional, setShowOptional] = useState(false);
  const [outputTab, setOutputTab] = useState<
    "breakdown" | "intelligence" | "report" | "request"
  >("breakdown");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setClaimId(activeClaim.id);
    setVendorName(activeClaim.vendor_name);
    setProduct(activeClaim.product_or_service);
    setCategory(activeClaim.claim_category);
    setClaimStatement(activeClaim.claim_statement);
    setMechanisms(activeClaim.claimed_mechanisms);
    setFrameworksTargeted(
      activeClaim.frameworks_targeted.length > 0
        ? activeClaim.frameworks_targeted
        : ["EU AI Act Art. 50"]
    );
    setDrafts(buildInitialDrafts(activeClaim, catalog));
    setExpandedType(
      CLAIM_CATEGORIES[activeClaim.claim_category]?.required_evidence[0] ?? null
    );
    setFeedback(null);
  }, [activeClaim, catalog]);

  const requiredEvidence = CLAIM_CATEGORIES[category]?.required_evidence ?? [];
  const optionalEvidence = OPTIONAL_EVIDENCE_BY_CATEGORY[category] ?? [];

  // Duplicate SHA-256 index across other saved reviews
  const existingHashes = useMemo(() => {
    const index = new Map<string, string>();
    for (const r of registry) {
      if (r.claim.id === claimId) continue;
      for (const e of r.claim.evidence) {
        if (e.content_hash) {
          index.set(e.content_hash, `${r.claim.vendor_name} (${e.evidence_type})`);
        }
      }
    }
    return index;
  }, [registry, claimId]);

  const getDraft = (etype: string): ArtifactDraft => {
    return (
      drafts[etype] ?? {
        attached: false,
        title: catalog[etype]?.name ?? etype,
        filename: null,
        contentHash: null,
        contentBytes: null,
        pastedText: "",
        expiresAt: "",
        rejectionReason: "",
        status: EvidenceStatus.UPLOADED,
        technicalScore: null,
        notes: [],
        independentLab: false,
        c2paSignal: false,
        matchedAttackTerms: [],
      }
    );
  };

  const updateDraft = (etype: string, patch: Partial<ArtifactDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [etype]: {
        ...(prev[etype] ?? getDraft(etype)),
        ...patch,
      },
    }));
  };

  const currentClaim: VendorClaim = useMemo(() => {
    const visibleTypes = [
      ...requiredEvidence,
      ...optionalEvidence.filter((t) => drafts[t]?.attached),
    ];
    const now = new Date().toISOString();
    const evidence: EvidenceArtifact[] = visibleTypes
      .filter((etype) => drafts[etype]?.attached)
      .map((etype) => {
        const d = drafts[etype];
        return {
          id: createId(),
          evidence_type: etype,
          title: d.title,
          filename: d.filename,
          content_hash: d.contentHash,
          expires_at: d.expiresAt || null,
          rejection_reason: d.rejectionReason || null,
          uploaded_at: now,
          status: d.status,
          technical_score: d.technicalScore,
          reviewer_notes: d.notes.join("; ") || undefined,
          metadata: d.independentLab ? { independent_lab: true } : {},
        };
      });

    return {
      id: claimId,
      vendor_name: vendorName.trim() || "Untitled Vendor",
      product_or_service: product.trim() || "AI Service",
      claim_category: category,
      claim_statement: claimStatement,
      claimed_mechanisms: mechanisms,
      frameworks_targeted: frameworksTargeted,
      submitted_at: activeClaim.submitted_at,
      status: ClaimStatus.SCORED,
      evidence,
    };
  }, [
    claimId,
    vendorName,
    product,
    category,
    claimStatement,
    mechanisms,
    frameworksTargeted,
    activeClaim.submitted_at,
    requiredEvidence,
    optionalEvidence,
    drafts,
  ]);

  const score = useMemo(() => scoreClaim(currentClaim), [currentClaim]);
  const intelligence = useMemo(
    () => analyzeClaimStatement(claimStatement, mechanisms),
    [claimStatement, mechanisms]
  );
  const detectNote = useMemo(
    () => simulateWatermarkDetectability(claimStatement, mechanisms),
    [claimStatement, mechanisms]
  );
  const evidenceRequest = useMemo(
    () => generateEvidenceRequest(currentClaim),
    [currentClaim]
  );

  const toggleMechanism = (option: string) => {
    const next = mechanisms.includes(option)
      ? mechanisms.filter((m) => m !== option)
      : [...mechanisms, option];
    setMechanisms(next);

    setDrafts((prev) => {
      const updated = { ...prev };
      for (const [etype, d] of Object.entries(updated)) {
        if (d.filename || d.contentBytes) {
          const res = validateArtifact(
            etype,
            d.filename,
            d.contentBytes,
            next
          );
          updated[etype] = {
            ...d,
            technicalScore: res.technical_score,
            notes: res.notes,
            c2paSignal: res.c2pa_signal,
            matchedAttackTerms: res.matched_attack_terms,
          };
        }
      }
      return updated;
    });
  };

  const toggleFramework = (fw: string) => {
    setFrameworksTargeted((prev) =>
      prev.includes(fw) ? prev.filter((item) => item !== fw) : [...prev, fw]
    );
  };

  const handleFileUpload = async (
    etype: string,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const res = validateArtifact(etype, file.name, bytes, mechanisms);
    const hash = await computeContentHash(bytes);

    updateDraft(etype, {
      attached: true,
      filename: file.name,
      contentBytes: bytes,
      contentHash: hash || null,
      status: res.status,
      technicalScore: res.technical_score,
      notes: res.notes,
      c2paSignal: res.c2pa_signal,
      matchedAttackTerms: res.matched_attack_terms,
    });

    onLogAudit(
      "evidence_uploaded",
      claimId,
      vendorName || "Draft Vendor",
      `Uploaded ${file.name} for ${etype} (SHA-256 ${hash.slice(0, 10)}…)`
    );
  };

  const handleAnalyzePastedText = async (etype: string) => {
    const d = getDraft(etype);
    if (!d.pastedText.trim()) return;
    const bytes = new TextEncoder().encode(d.pastedText);
    const syntheticName = d.filename || `${etype}_pasted.txt`;
    const res = validateArtifact(etype, syntheticName, bytes, mechanisms);
    const hash = await computeContentHash(bytes);

    updateDraft(etype, {
      attached: true,
      filename: syntheticName,
      contentBytes: bytes,
      contentHash: hash || null,
      status: res.status,
      technicalScore: res.technical_score,
      notes: res.notes,
      c2paSignal: res.c2pa_signal,
      matchedAttackTerms: res.matched_attack_terms,
    });

    onLogAudit(
      "evidence_validated",
      claimId,
      vendorName || "Draft Vendor",
      `Validated pasted excerpt for ${etype} (heuristic signal ${res.technical_score.toFixed(2)})`
    );
  };

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const handleSave = () => {
    onSaveReview(currentClaim);
    showNotice("Review saved to Vendor Registry.");
  };

  const handleDownloadMarkdown = () => {
    const md = renderMarkdownReport(currentClaim, score);
    const slug = (vendorName || "vendor")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");
    downloadTextFile(md, `${slug}_vendorproof_report.md`, "text/markdown");
    onLogAudit(
      "report_exported",
      claimId,
      vendorName || "Draft Vendor",
      `Exported Markdown report (${score.overall_score.toFixed(1)} / ${score.decision_band})`
    );
  };

  const handleDownloadHtml = () => {
    const html = renderHtmlReport(currentClaim, score);
    const slug = (vendorName || "vendor")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");
    downloadTextFile(html, `${slug}_vendorproof_report.html`, "text/html");
    onLogAudit(
      "report_exported",
      claimId,
      vendorName || "Draft Vendor",
      `Exported HTML report (${score.overall_score.toFixed(1)} / ${score.decision_band})`
    );
  };

  const handleCopyRequestJson = async () => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(evidenceRequest, null, 2)
      );
      showNotice("Evidence request JSON copied.");
    } catch {
      showNotice("Could not access clipboard.");
    }
  };

  const validRequiredCount = Math.round(
    score.evidence_coverage * requiredEvidence.length
  );

  const renderArtifactRow = (etype: string, isOptional: boolean) => {
    const info = catalog[etype];
    const d = getDraft(etype);
    const isOpen = expandedType === etype;
    const duplicateSource = d.contentHash
      ? existingHashes.get(d.contentHash)
      : undefined;

    return (
      <div key={etype} className="border-b border-[#1E293B] last:border-b-0">
        <button
          type="button"
          onClick={() => setExpandedType(isOpen ? null : etype)}
          className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[#0D1526]"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-medium text-[#F4F3EF]">
                {info?.name ?? etype}
              </span>
              {isOptional && (
                <span className="text-xs text-[#929CAB]">Optional</span>
              )}
              {duplicateSource && (
                <span className="text-xs text-amber-300">
                  Duplicate hash detected
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#929CAB]">
              <span className="font-[family-name:var(--font-mono)]">
                {etype}
              </span>
              {info?.preferred_formats?.length ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{info.preferred_formats.join(" / ")}</span>
                </>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4 text-xs">
            <span
              className={
                !d.attached
                  ? "text-[#929CAB]"
                  : d.status === EvidenceStatus.REJECTED
                    ? "text-red-400"
                    : d.status === EvidenceStatus.VERIFIED
                      ? "text-emerald-300"
                      : "text-[#C8A96B]"
              }
            >
              {d.attached ? d.status.replaceAll("_", " ") : "Missing"}
            </span>
            {d.technicalScore !== null && d.attached && (
              <span className="font-[family-name:var(--font-mono)] tabular-nums text-[#D9E0E8]">
                {d.technicalScore.toFixed(2)}
              </span>
            )}
            <span className="text-[#929CAB]" aria-hidden="true">
              {isOpen ? "−" : "+"}
            </span>
          </div>
        </button>

        {isOpen && (
          <div className="space-y-4 bg-[#030509]/60 px-5 py-5">
            <p className="max-w-3xl text-xs leading-relaxed text-[#929CAB]">
              {info?.description ?? ""}
            </p>

            {duplicateSource && (
              <div className="rounded-md border border-amber-500/35 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-200">
                Exact SHA-256 match found in another saved review:{" "}
                <strong className="font-medium">{duplicateSource}</strong>.
                Confirm this artifact legitimately covers this product.
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor={`title-${etype}`}
                  className="mb-1.5 block text-xs text-[#D9E0E8]"
                >
                  Artifact label
                </label>
                <input
                  id={`title-${etype}`}
                  type="text"
                  value={d.title}
                  onChange={(e) => updateDraft(etype, { title: e.target.value })}
                  className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={`status-${etype}`}
                  className="mb-1.5 block text-xs text-[#D9E0E8]"
                >
                  Verification lifecycle
                </label>
                <select
                  id={`status-${etype}`}
                  value={d.status}
                  disabled={!d.attached}
                  onChange={(e) =>
                    updateDraft(etype, {
                      status: e.target.value as EvidenceStatus,
                    })
                  }
                  className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-xs text-[#F4F3EF] disabled:opacity-50 focus:border-[#C8A96B] focus:outline-none"
                >
                  <option value={EvidenceStatus.UPLOADED}>Uploaded</option>
                  <option value={EvidenceStatus.PROVIDED}>Provided</option>
                  <option value={EvidenceStatus.PARTIAL}>
                    Partially validated
                  </option>
                  <option value={EvidenceStatus.TECHNICALLY_VERIFIED}>
                    Technically verified
                  </option>
                  <option value={EvidenceStatus.VERIFIED}>
                    Independently verified
                  </option>
                  <option value={EvidenceStatus.REJECTED}>Rejected</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor={`exp-${etype}`}
                  className="mb-1.5 block text-xs text-[#D9E0E8]"
                >
                  Expiry date (optional)
                </label>
                <input
                  id={`exp-${etype}`}
                  type="date"
                  value={d.expiresAt}
                  disabled={!d.attached}
                  onChange={(e) =>
                    updateDraft(etype, { expiresAt: e.target.value })
                  }
                  className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 font-[family-name:var(--font-mono)] text-xs text-[#F4F3EF] disabled:opacity-50 focus:border-[#C8A96B] focus:outline-none"
                />
              </div>
            </div>

            {d.attached && d.status === EvidenceStatus.REJECTED && (
              <div>
                <label
                  htmlFor={`rej-${etype}`}
                  className="mb-1.5 block text-xs text-red-300"
                >
                  Rejection reason (recorded in remediation gaps)
                </label>
                <input
                  id={`rej-${etype}`}
                  type="text"
                  value={d.rejectionReason}
                  onChange={(e) =>
                    updateDraft(etype, { rejectionReason: e.target.value })
                  }
                  placeholder="e.g. Missing methodology, outdated checkpoint, unsigned PDF..."
                  className="w-full rounded-md border border-red-500/40 bg-[#0D1526] px-3 py-2 text-xs text-[#F4F3EF] focus:border-red-400 focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <label
                  htmlFor={`file-${etype}`}
                  className="mb-1.5 block text-xs text-[#D9E0E8]"
                >
                  Upload artifact file
                </label>
                <input
                  id={`file-${etype}`}
                  type="file"
                  onChange={(e) => handleFileUpload(etype, e)}
                  className="block w-full cursor-pointer rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-xs text-[#D9E0E8] file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-[#1E293B] file:px-3 file:py-1 file:text-xs file:font-medium file:text-[#F4F3EF] hover:file:bg-[#315D91]"
                />
              </div>

              <div className="flex flex-wrap items-end gap-5 pb-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#D9E0E8]">
                  <input
                    type="checkbox"
                    checked={d.attached}
                    onChange={(e) =>
                      updateDraft(etype, {
                        attached: e.target.checked,
                        status:
                          e.target.checked && d.status === EvidenceStatus.MISSING
                            ? EvidenceStatus.UPLOADED
                            : d.status,
                        technicalScore:
                          e.target.checked && d.technicalScore === null
                            ? 0.45
                            : d.technicalScore,
                      })
                    }
                    className="h-4 w-4 accent-[#C8A96B]"
                  />
                  Mark as attached
                </label>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#D9E0E8]">
                  <input
                    type="checkbox"
                    checked={d.independentLab}
                    onChange={(e) =>
                      updateDraft(etype, { independentLab: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#C8A96B]"
                  />
                  Independent lab / audit
                </label>
              </div>
            </div>

            {/* Inline excerpt validation */}
            <div>
              <label
                htmlFor={`paste-${etype}`}
                className="mb-1.5 block text-xs text-[#D9E0E8]"
              >
                Or paste manifest / report excerpt to inspect signals
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <textarea
                  id={`paste-${etype}`}
                  rows={2}
                  value={d.pastedText}
                  onChange={(e) =>
                    updateDraft(etype, { pastedText: e.target.value })
                  }
                  placeholder="Paste C2PA JSON manifest, watermark spec excerpt, or robustness summary..."
                  className="min-w-0 flex-1 rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-xs text-[#F4F3EF] placeholder:text-[#929CAB]/60 focus:border-[#C8A96B] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAnalyzePastedText(etype)}
                  disabled={!d.pastedText.trim()}
                  className="shrink-0 cursor-pointer self-start whitespace-nowrap rounded-md border border-[#1E293B] bg-[#0D1526] px-4 py-2 text-xs font-medium text-[#D9E0E8] transition-colors hover:border-[#C8A96B] hover:text-[#F4F3EF] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Validate excerpt
                </button>
              </div>
            </div>

            {/* Validation readout */}
            {d.attached && (
              <div className="border-t border-[#1E293B] pt-3 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#D9E0E8]">
                  <span>
                    Heuristic signal:{" "}
                    <span className="font-[family-name:var(--font-mono)] tabular-nums text-[#C8A96B]">
                      {(d.technicalScore ?? 0).toFixed(2)}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-[#929CAB]">
                    ·
                  </span>
                  <span className="text-[#929CAB]">
                    {d.contentHash
                      ? `REAL SHA-256 ${d.contentHash.slice(0, 12)}…`
                      : "No binary hash"}
                  </span>
                  <span aria-hidden="true" className="text-[#929CAB]">
                    ·
                  </span>
                  <span
                    className={
                      d.c2paSignal ? "text-amber-200" : "text-[#929CAB]"
                    }
                  >
                    {d.c2paSignal
                      ? "SIMULATED C2PA keyword match"
                      : "C2PA signature verification: NOT AVAILABLE"}
                  </span>
                </div>

                {d.notes.length > 0 && (
                  <ul className="mt-2 space-y-1 text-[#929CAB]">
                    {d.notes.map((n, idx) => (
                      <li key={idx}>— {n}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Sample Dossier Loader Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E293B] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs text-[#929CAB]">Load dossier:</span>
          {SAMPLE_DOSSIERS.map((sample) => (
            <button
              key={sample.key}
              type="button"
              onClick={() => onLoadSample(sample)}
              className={`cursor-pointer whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                vendorName === sample.vendor_name &&
                category === sample.claim_category
                  ? "border-[#C8A96B]/70 bg-[#101827] text-[#C8A96B]"
                  : "border-[#1E293B] bg-[#080F1D] text-[#D9E0E8] hover:border-[#AAB7C8]/50"
              }`}
            >
              {sample.vendor_name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onResetBlank}
          className="cursor-pointer whitespace-nowrap text-xs text-[#929CAB] underline-offset-4 hover:text-[#F4F3EF] hover:underline"
        >
          Reset blank form
        </button>
      </div>

      {/* Live Executive Score Strip */}
      <section aria-label="Claim score summary">
        <div className="grid grid-cols-2 border border-[#1E293B] bg-[#080F1D] lg:grid-cols-4">
          <div className="border-b border-r border-[#1E293B] p-5 lg:border-b-0">
            <p className="text-xs text-[#929CAB]">Claim-to-Proof Score</p>
            <p className="mt-2 font-[family-name:var(--font-mono)] text-3xl font-medium tabular-nums text-[#C8A96B]">
              {score.overall_score.toFixed(1)}
              <span className="ml-1 text-sm font-normal text-[#929CAB]">
                / 100
              </span>
            </p>
          </div>

          <div className="border-b border-[#1E293B] p-5 lg:border-b-0 lg:border-r">
            <p className="text-xs text-[#929CAB]">Decision Band</p>
            <p
              className={`mt-2 text-2xl font-semibold tracking-wide ${bandTextColor(
                score.decision_band
              )}`}
            >
              {score.decision_band}
            </p>
            {score.uncapped_band !== score.decision_band && (
              <p className="mt-0.5 text-[11px] text-amber-300">
                Capped from {score.uncapped_band} by mandatory gate
              </p>
            )}
          </div>

          <div className="border-r border-[#1E293B] p-5">
            <p className="text-xs text-[#929CAB]">Valid Evidence Coverage</p>
            <p className="mt-2 font-[family-name:var(--font-mono)] text-3xl font-medium tabular-nums text-[#F4F3EF]">
              {Math.round(score.evidence_coverage * 100)}%
            </p>
            <p className="mt-0.5 text-xs tabular-nums text-[#929CAB]">
              {validRequiredCount} of {requiredEvidence.length} required
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs text-[#929CAB]">Claim Language Risk</p>
            <p
              className={`mt-2 text-xl font-medium ${
                intelligence.risk_summary === "Elevated"
                  ? "text-amber-300"
                  : intelligence.risk_summary === "Moderate"
                    ? "text-[#D9E0E8]"
                    : "text-emerald-300"
              }`}
            >
              {intelligence.risk_summary}
            </p>
            <p className="mt-0.5 text-xs text-[#929CAB]">
              {intelligence.findings.length} linguistic{" "}
              {intelligence.findings.length === 1 ? "flag" : "flags"} ·{" "}
              {formatFrameworkLabel(score.framework_alignment.primary)}
            </p>
          </div>
        </div>
      </section>

      {/* Main 2-column Workspace Grid */}
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        {/* Left: Input + Evidence */}
        <div className="space-y-8 xl:col-span-7">
          {/* 01. Claim Registration */}
          <section className="rounded-md border border-[#1E293B] bg-[#080F1D]">
            <div className="border-b border-[#1E293B] px-5 py-4">
              <h2 className="text-2xl font-medium text-[#C8A96B]">
                01. Vendor Claim Registration
              </h2>
              <p className="mt-0.5 text-xs text-[#929CAB]">
                Record the vendor claim statement, category, and marking
                mechanisms to map required proof.
              </p>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="vp-vendor"
                    className="mb-1.5 block text-xs text-[#D9E0E8]"
                  >
                    Vendor name
                  </label>
                  <input
                    id="vp-vendor"
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="e.g. NovaSynth Labs"
                    className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vp-product"
                    className="mb-1.5 block text-xs text-[#D9E0E8]"
                  >
                    Product or service
                  </label>
                  <input
                    id="vp-product"
                    type="text"
                    value={product}
                    onChange={(e) => setProduct(e.target.value)}
                    placeholder="e.g. NovaGen Studio"
                    className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="vp-category"
                  className="mb-1.5 block text-xs text-[#D9E0E8]"
                >
                  Claim category
                </label>
                <select
                  id="vp-category"
                  value={category}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setCategory(nextCat);
                    setExpandedType(
                      CLAIM_CATEGORIES[nextCat]?.required_evidence[0] ?? null
                    );
                  }}
                  className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                >
                  {categoryKeys.map((key) => (
                    <option key={key} value={key}>
                      {CLAIM_CATEGORIES[key].title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="vp-statement"
                  className="mb-1.5 block text-xs text-[#D9E0E8]"
                >
                  Claim statement
                </label>
                <textarea
                  id="vp-statement"
                  rows={3}
                  value={claimStatement}
                  onChange={(e) => setClaimStatement(e.target.value)}
                  className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-sm leading-relaxed text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-2 block text-xs text-[#D9E0E8]">
                  Claimed marking and transparency mechanisms
                </span>
                <div className="flex flex-wrap gap-2">
                  {MECHANISM_OPTIONS.map((option) => {
                    const active = mechanisms.includes(option);
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => toggleMechanism(option)}
                        className={`cursor-pointer whitespace-nowrap rounded-md border px-3 py-1.5 text-xs transition-colors ${
                          active
                            ? "border-[#C8A96B] bg-[#C8A96B]/12 text-[#C8A96B]"
                            : "border-[#1E293B] bg-[#0D1526] text-[#929CAB] hover:text-[#D9E0E8]"
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="mb-2 block text-xs text-[#D9E0E8]">
                  Target frameworks
                </span>
                <div className="flex flex-wrap gap-2">
                  {TARGET_FRAMEWORKS.map((fw) => {
                    const active = frameworksTargeted.includes(fw);
                    return (
                      <button
                        key={fw}
                        type="button"
                        onClick={() => toggleFramework(fw)}
                        className={`cursor-pointer whitespace-nowrap rounded-md border px-3 py-1.5 text-xs transition-colors ${
                          active
                            ? "border-[#AAB7C8]/70 bg-[#101827] text-[#F4F3EF]"
                            : "border-[#1E293B] bg-[#0D1526] text-[#929CAB] hover:text-[#D9E0E8]"
                        }`}
                      >
                        {fw}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* 02. Evidence Artifacts */}
          <section className="rounded-md border border-[#1E293B] bg-[#080F1D]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] px-5 py-4">
              <div>
                <h2 className="text-2xl font-medium text-[#C8A96B]">
                  02. Evidence Artifacts & Verification
                </h2>
                <p className="mt-0.5 text-xs text-[#929CAB]">
                  Track uploaded lifecycle, SHA-256 duplicate checks, expiry,
                  and honest verification tiers.
                </p>
              </div>
              {optionalEvidence.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOptional((v) => !v)}
                  className="cursor-pointer whitespace-nowrap text-xs text-[#AAB7C8] underline-offset-4 hover:text-[#C8A96B] hover:underline"
                >
                  {showOptional
                    ? "Hide optional artifacts"
                    : `Show ${optionalEvidence.length} optional`}
                </button>
              )}
            </div>

            <div>
              {requiredEvidence.map((etype) => renderArtifactRow(etype, false))}
              {showOptional &&
                optionalEvidence.map((etype) => renderArtifactRow(etype, true))}
            </div>
          </section>
        </div>

        {/* Right: Scoring Breakdown, Claim Intelligence & Actions */}
        <div className="space-y-6 xl:col-span-5">
          <section className="rounded-md border border-[#1E293B] bg-[#080F1D]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] px-5 py-4">
              <h2 className="text-2xl font-medium text-[#C8A96B]">
                03. Assessment Output
              </h2>
              <span
                className={`rounded border px-2 py-0.5 text-xs font-medium ${bandSubtleBorder(
                  score.decision_band
                )}`}
              >
                {score.decision_band}
              </span>
            </div>

            {/* Output Tabs */}
            <div
              role="tablist"
              aria-label="Assessment output views"
              className="flex overflow-x-auto border-b border-[#1E293B] px-5"
            >
              {(
                [
                  ["breakdown", "Score"],
                  ["intelligence", `Claim flags (${intelligence.findings.length})`],
                  ["report", "Report"],
                  ["request", "JSON"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={outputTab === id}
                  type="button"
                  onClick={() => setOutputTab(id)}
                  className={`mr-5 cursor-pointer whitespace-nowrap border-b-2 py-3 text-xs font-medium transition-colors ${
                    outputTab === id
                      ? "border-[#C8A96B] text-[#F4F3EF]"
                      : "border-transparent text-[#929CAB] hover:text-[#D9E0E8]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-5">
              {outputTab === "breakdown" && (
                <div className="space-y-6">
                  {/* Mandatory gates */}
                  {score.gate_flags.length > 0 && (
                    <div className="space-y-2 rounded-md border border-red-500/35 bg-red-950/20 p-4 text-xs">
                      <p className="font-semibold text-red-300">
                        Mandatory compliance gates triggered
                      </p>
                      {score.gate_flags.map((gate) => (
                        <p key={gate.code} className="leading-relaxed text-red-100/90">
                          — {gate.reason}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Dimensions */}
                  <div className="divide-y divide-[#1E293B]">
                    {score.dimension_scores.map((d) => {
                      const pct = Math.round(d.raw_score * 100);
                      return (
                        <div key={d.dimension} className="py-3.5 first:pt-0">
                          <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="font-medium capitalize text-[#F4F3EF]">
                              {d.dimension.replaceAll("_", " ")}
                            </span>
                            <span className="shrink-0 font-[family-name:var(--font-mono)] text-xs tabular-nums text-[#D9E0E8]">
                              {pct}% · w={d.weight.toFixed(2)}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#101827]">
                            <div
                              className="h-full bg-[#C8A96B] transition-all duration-200"
                              style={{
                                width: `${Math.min(100, Math.max(0, pct))}%`,
                              }}
                            />
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-[#929CAB]">
                            {d.rationale}
                          </p>
                          {d.missing_items.length > 0 && (
                            <p className="mt-1 text-xs text-amber-300">
                              Missing: {d.missing_items.join(", ")}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Technical Feasibility Notes */}
                  {score.technical_feasibility_notes.length > 0 && (
                    <div className="border-t border-[#1E293B] pt-4">
                      <h3 className="text-lg font-medium text-[#D9E0E8]">
                        Technical feasibility notes
                      </h3>
                      <ul className="mt-2 space-y-2 text-xs leading-relaxed text-[#D9E0E8]">
                        {score.technical_feasibility_notes.map((n, i) => (
                          <li key={i}>— {n}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Research caution */}
                  <div className="rounded-md border border-amber-500/30 bg-amber-950/20 p-4 text-xs leading-relaxed">
                    <p className="font-medium text-amber-200">
                      Detectability research caution
                    </p>
                    <p className="mt-1.5 text-amber-100/90">
                      {detectNote.public_research_note}
                    </p>
                    <p className="mt-2 text-[#D9E0E8]">
                      {detectNote.recommendation}
                    </p>
                  </div>

                  {/* Recommendations */}
                  <div className="border-t border-[#1E293B] pt-4">
                    <h3 className="text-lg font-medium text-[#D9E0E8]">
                      Remediation recommendations
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#929CAB]">
                      {score.recommendations.map((rec, i) => (
                        <li key={i}>— {rec}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {outputTab === "intelligence" && (
                <div className="space-y-5 text-xs">
                  <div className="rounded-md border border-[#1E293B] bg-[#030509] p-3.5 text-[#929CAB]">
                    {intelligence.disclaimer}
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[#D9E0E8]">
                    <span>
                      Modalities:{" "}
                      <strong className="font-medium text-[#C8A96B]">
                        {intelligence.modalities.join(", ")}
                      </strong>
                    </span>
                    <span aria-hidden="true" className="text-[#929CAB]">
                      ·
                    </span>
                    <span>
                      Detected mechanisms:{" "}
                      {intelligence.extracted_mechanisms.length > 0
                        ? intelligence.extracted_mechanisms.join(", ")
                        : "None explicitly named"}
                    </span>
                  </div>

                  {intelligence.findings.length === 0 ? (
                    <p className="py-4 text-[#929CAB]">
                      No absolute, ambiguous, or feasibility risk phrases
                      flagged by rule-based inspection.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#1E293B]">
                      {intelligence.findings.map((f) => (
                        <div key={f.id} className="py-3.5 first:pt-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-medium text-[#F4F3EF]">
                              “{f.matched_phrase}”
                            </span>
                            <span
                              className={`shrink-0 uppercase ${
                                f.severity === "high"
                                  ? "text-amber-300"
                                  : "text-[#AAB7C8]"
                              }`}
                            >
                              {f.severity}
                            </span>
                          </div>
                          <p className="mt-1 leading-relaxed text-[#929CAB]">
                            {f.explanation}
                          </p>
                          <p className="mt-1.5 text-[#D9E0E8]">
                            Follow-up: {f.question}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {outputTab === "report" && (
                <pre className="max-h-[30rem] overflow-auto whitespace-pre-wrap rounded-md border border-[#1E293B] bg-[#030509] p-4 font-[family-name:var(--font-mono)] text-[11px] leading-relaxed text-[#D9E0E8]">
                  {renderMarkdownReport(currentClaim, score)}
                </pre>
              )}

              {outputTab === "request" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#929CAB]">
                    <span>
                      Missing items:{" "}
                      <strong className="font-[family-name:var(--font-mono)] tabular-nums text-[#C8A96B]">
                        {evidenceRequest.missing_count}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyRequestJson}
                      className="cursor-pointer whitespace-nowrap text-[#AAB7C8] underline-offset-4 hover:text-[#C8A96B] hover:underline"
                    >
                      Copy JSON
                    </button>
                  </div>
                  <pre className="max-h-[28rem] overflow-auto rounded-md border border-[#1E293B] bg-[#030509] p-4 font-[family-name:var(--font-mono)] text-[11px] leading-relaxed text-[#D9E0E8]">
                    {JSON.stringify(evidenceRequest, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Action Footer */}
            <div className="space-y-3 border-t border-[#1E293B] px-5 py-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  className="cursor-pointer whitespace-nowrap rounded-md bg-[#C8A96B] px-4 py-2 text-xs font-semibold text-[#030509] transition-colors hover:bg-[#d8bc82]"
                >
                  Save to Registry
                </button>
                <button
                  type="button"
                  onClick={() => onOpenRequestView(currentClaim)}
                  className="cursor-pointer whitespace-nowrap rounded-md border border-[#1E293B] bg-[#0D1526] px-4 py-2 text-xs font-medium text-[#D9E0E8] transition-colors hover:border-[#C8A96B] hover:text-[#F4F3EF]"
                >
                  Draft Evidence Request
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const fname = exportPdfReport(currentClaim, score);
                    showNotice(`Downloaded ${fname}`);
                    onLogAudit(
                      "report_exported",
                      claimId,
                      vendorName || "Draft Vendor",
                      `Exported PDF report (${score.overall_score.toFixed(1)} / ${score.decision_band})`
                    );
                  }}
                  className="cursor-pointer whitespace-nowrap font-medium text-[#C8A96B] underline-offset-4 hover:underline"
                >
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const fname = await exportDocxReport(currentClaim, score);
                    showNotice(`Downloaded ${fname}`);
                    onLogAudit(
                      "report_exported",
                      claimId,
                      vendorName || "Draft Vendor",
                      `Exported DOCX report (${score.overall_score.toFixed(1)} / ${score.decision_band})`
                    );
                  }}
                  className="cursor-pointer whitespace-nowrap font-medium text-[#C8A96B] underline-offset-4 hover:underline"
                >
                  Download DOCX
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="cursor-pointer whitespace-nowrap text-[#AAB7C8] underline-offset-4 hover:text-[#C8A96B] hover:underline"
                >
                  Markdown
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="cursor-pointer whitespace-nowrap text-[#AAB7C8] underline-offset-4 hover:text-[#C8A96B] hover:underline"
                >
                  HTML
                </button>
                {feedback && (
                  <span className="text-emerald-300">{feedback}</span>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
