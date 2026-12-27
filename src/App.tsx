import { useMemo, useState, type ChangeEvent } from "react";
import {
  CLAIM_CATEGORIES,
  ClaimStatus,
  EvidenceStatus,
  computeContentHash,
  createId,
  generateEvidenceRequest,
  getEvidenceCatalog,
  renderHtmlReport,
  renderMarkdownReport,
  scoreClaim,
  simulateWatermarkDetectability,
  validateArtifact,
  type ClaimScore,
  type DetectabilityNote,
  type EvidenceArtifact,
  type EvidenceRequestPackage,
  type VendorClaim,
} from "./vendorproof";

const MECHANISM_OPTIONS = [
  "C2PA metadata",
  "Imperceptible watermark (image)",
  "SynthID-style text watermark",
  "Visible label / disclosure",
  "Detection API",
  "Human review process",
  "Other",
];

const DEFAULT_CLAIM_STATEMENT =
  "All synthetic image and video outputs are marked with C2PA Content Credentials " +
  "and an imperceptible watermark designed to survive common transformations. " +
  "A free detection endpoint is provided. Text outputs carry a machine-readable header " +
  "and optional statistical watermark where technically feasible.";

interface EvidenceUploadState {
  title: string;
  filename: string | null;
  contentHash: string | null;
  contentBytes: Uint8Array | null;
  status: EvidenceStatus | null;
  technicalScore: number | null;
  notes: string[];
  markProvidedDemo: boolean;
}

interface ScoreOutput {
  claim: VendorClaim;
  score: ClaimScore;
  detectNote: DetectabilityNote;
  markdownReport: string;
  htmlReport: string;
  evidenceRequest: EvidenceRequestPackage;
}

function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function App() {
  const catalog = useMemo(() => getEvidenceCatalog(), []);
  const categoryKeys = useMemo(() => Object.keys(CLAIM_CATEGORIES), []);

  const [vendorName, setVendorName] = useState("NovaSynth Labs");
  const [product, setProduct] = useState("NovaGen Studio (genAI image + text)");
  const [category, setCategory] = useState(categoryKeys[0] ?? "genai_marking");
  const [mechanisms, setMechanisms] = useState<string[]>([
    "C2PA metadata",
    "Imperceptible watermark (image)",
  ]);
  const [claimStatement, setClaimStatement] = useState(DEFAULT_CLAIM_STATEMENT);
  const [evidenceStates, setEvidenceStates] = useState<
    Record<string, EvidenceUploadState>
  >({});
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>(
    {}
  );
  const [output, setOutput] = useState<ScoreOutput | null>(null);

  const requiredEvidence =
    CLAIM_CATEGORIES[category]?.required_evidence ?? [];

  const getEvidenceState = (etype: string): EvidenceUploadState => {
    const existing = evidenceStates[etype];
    if (existing) return existing;
    return {
      title: catalog[etype]?.name ?? etype,
      filename: null,
      contentHash: null,
      contentBytes: null,
      status: null,
      technicalScore: null,
      notes: [],
      markProvidedDemo: false,
    };
  };

  const toggleMechanism = (option: string) => {
    setMechanisms((prev) => {
      const next = prev.includes(option)
        ? prev.filter((item) => item !== option)
        : [...prev, option];
      // Re-run artifact validation for any already-uploaded files
      setEvidenceStates((prevStates) => {
        const updated = { ...prevStates };
        for (const [etype, st] of Object.entries(updated)) {
          if (st.filename || st.contentBytes) {
            const res = validateArtifact(
              etype,
              st.filename,
              st.contentBytes,
              next
            );
            updated[etype] = {
              ...st,
              status: res.status,
              technicalScore: res.technical_score,
              notes: res.notes,
            };
          }
        }
        return updated;
      });
      return next;
    });
  };

  const handleFileUpload = async (
    etype: string,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) {
      setEvidenceStates((prev) => ({
        ...prev,
        [etype]: {
          ...getEvidenceState(etype),
          filename: null,
          contentHash: null,
          contentBytes: null,
          status: null,
          technicalScore: null,
          notes: [],
        },
      }));
      return;
    }

    const buffer = await file.arrayBuffer();
    const content = new Uint8Array(buffer);
    const validation = validateArtifact(etype, file.name, content, mechanisms);
    const hash = await computeContentHash(content);

    setEvidenceStates((prev) => ({
      ...prev,
      [etype]: {
        ...(prev[etype] ?? {
          title: catalog[etype]?.name ?? etype,
          markProvidedDemo: false,
        }),
        filename: file.name,
        contentHash: hash || null,
        contentBytes: content,
        status: validation.status,
        technicalScore: validation.technical_score,
        notes: validation.notes,
      },
    }));
  };

  const handleTitleChange = (etype: string, value: string) => {
    setEvidenceStates((prev) => ({
      ...prev,
      [etype]: {
        ...getEvidenceState(etype),
        title: value,
      },
    }));
  };

  const handleMarkProvidedChange = (etype: string, checked: boolean) => {
    setEvidenceStates((prev) => ({
      ...prev,
      [etype]: {
        ...getEvidenceState(etype),
        markProvidedDemo: checked,
      },
    }));
  };

  const toggleExpanded = (etype: string) => {
    setExpandedItems((prev) => ({ ...prev, [etype]: !prev[etype] }));
  };

  const handleRunScoring = () => {
    const now = new Date().toISOString();
    const evidenceList: EvidenceArtifact[] = [];

    for (const etype of requiredEvidence) {
      const st = getEvidenceState(etype);
      if (st.filename && st.status) {
        evidenceList.push({
          id: createId(),
          evidence_type: etype,
          title: st.title,
          filename: st.filename,
          content_hash: st.contentHash,
          uploaded_at: now,
          status: st.status,
          technical_score: st.technicalScore,
          reviewer_notes: st.notes.join("; "),
          metadata: {},
        });
      } else if (st.markProvidedDemo) {
        evidenceList.push({
          id: createId(),
          evidence_type: etype,
          title: st.title,
          uploaded_at: now,
          status: EvidenceStatus.PROVIDED,
          technical_score: 0.45,
          reviewer_notes: "Demo placeholder – no binary artifact supplied.",
          metadata: {},
        });
      }
    }

    const claim: VendorClaim = {
      id: createId(),
      vendor_name: vendorName,
      product_or_service: product,
      claim_category: category,
      claim_statement: claimStatement,
      claimed_mechanisms: mechanisms,
      frameworks_targeted: [],
      submitted_at: now,
      status: ClaimStatus.SUBMITTED,
      evidence: evidenceList,
    };

    const score = scoreClaim(claim);
    const detectNote = simulateWatermarkDetectability(
      claimStatement,
      mechanisms
    );
    const markdownReport = renderMarkdownReport(claim, score);
    const htmlReport = renderHtmlReport(claim, score);
    const evidenceRequest = generateEvidenceRequest(claim);

    setOutput({
      claim,
      score,
      detectNote,
      markdownReport,
      htmlReport,
      evidenceRequest,
    });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#030509] text-[#F4F3EF] md:flex-row">
      {/* Sidebar */}
      <aside className="w-full shrink-0 border-b border-[#252F3D] bg-[#080F1D] p-6 md:w-72 md:border-r md:border-b-0">
        <h2 className="font-[family-name:var(--font-serif-display)] text-2xl font-medium tracking-wide text-[#C8A96B]">
          ∞ Cloud Dynasty
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-[#F4F3EF]">
          <strong className="font-semibold">
            Celestial Sovereignty Palette
          </strong>
          <br />
          <span className="text-[#D9E0E8]">
            Infinite Black · Midnight Navy · Dynasty Gold · Platinum
          </span>
        </p>

        <hr className="my-5 border-[#252F3D]" />

        <div className="text-sm">
          <p className="font-semibold text-[#F4F3EF]">Frameworks</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[#D9E0E8]">
            <li>EU AI Act Art. 50</li>
            <li>NIST AI RMF 1.0</li>
            <li>ISO/IEC 42001:2023</li>
          </ul>
        </div>

        <hr className="my-5 border-[#252F3D]" />

        <p className="text-sm italic leading-relaxed text-[#929CAB]">
          This demo produces decision-support scores only. It is not a
          conformity assessment or legal advice.
        </p>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 px-6 py-8 md:px-10">
        <div className="mx-auto max-w-5xl">
          <header>
            <h1 className="font-[family-name:var(--font-serif-display)] text-4xl font-medium tracking-wide text-[#C8A96B] md:text-5xl">
              VENDORPROOF AI
            </h1>
            <p className="mt-2 text-xs tracking-wide text-[#929CAB] md:text-sm">
              Cloud Dynasty · Beyond Boundaries. Beyond Time. · Claim-to-Proof
              Scoring for Vendor AI Compliance
            </p>
          </header>

          {/* 1 · Register Vendor Claim */}
          <section className="mt-10">
            <h2 className="font-[family-name:var(--font-serif-display)] text-2xl font-medium text-[#C8A96B]">
              1 · Register Vendor Claim
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="vendor-name"
                    className="mb-1.5 block text-sm text-[#D9E0E8]"
                  >
                    Vendor name
                  </label>
                  <input
                    id="vendor-name"
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    className="w-full rounded-lg border border-[#252F3D] bg-[#101827] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="product-service"
                    className="mb-1.5 block text-sm text-[#D9E0E8]"
                  >
                    Product / Service
                  </label>
                  <input
                    id="product-service"
                    type="text"
                    value={product}
                    onChange={(e) => setProduct(e.target.value)}
                    className="w-full rounded-lg border border-[#252F3D] bg-[#101827] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="claim-category"
                    className="mb-1.5 block text-sm text-[#D9E0E8]"
                  >
                    Claim category
                  </label>
                  <select
                    id="claim-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-[#252F3D] bg-[#101827] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                  >
                    {categoryKeys.map((key) => (
                      <option key={key} value={key}>
                        {CLAIM_CATEGORIES[key].title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="mb-1.5 block text-sm text-[#D9E0E8]">
                    Claimed marking / transparency mechanisms
                  </span>
                  <div className="flex flex-wrap gap-2 rounded-lg border border-[#252F3D] bg-[#101827] p-2.5">
                    {MECHANISM_OPTIONS.map((option) => {
                      const active = mechanisms.includes(option);
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => toggleMechanism(option)}
                          className={`rounded-md border px-2.5 py-1 text-xs transition ${
                            active
                              ? "border-[#C8A96B] bg-[#315D91]/40 text-[#F4F3EF]"
                              : "border-[#252F3D] bg-[#080F1D] text-[#929CAB] hover:text-[#D9E0E8]"
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="claim-statement"
                className="mb-1.5 block text-sm text-[#D9E0E8]"
              >
                Claim statement
              </label>
              <textarea
                id="claim-statement"
                rows={4}
                value={claimStatement}
                onChange={(e) => setClaimStatement(e.target.value)}
                className="w-full rounded-lg border border-[#252F3D] bg-[#101827] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
              />
            </div>
          </section>

          {/* 2 · Attach Evidence Artifacts */}
          <section className="mt-10">
            <h2 className="font-[family-name:var(--font-serif-display)] text-2xl font-medium text-[#C8A96B]">
              2 · Attach Evidence Artifacts
            </h2>
            <p className="mt-2 text-sm text-[#D9E0E8]">
              <strong className="font-semibold">
                Required evidence types for this category:
              </strong>{" "}
              <code className="rounded bg-[#101827] px-1.5 py-0.5 text-xs text-[#C8A96B]">
                {requiredEvidence.join(", ")}
              </code>
            </p>

            <div className="mt-4 space-y-2.5">
              {requiredEvidence.map((etype) => {
                const info = catalog[etype];
                const state = getEvidenceState(etype);
                const isOpen = Boolean(expandedItems[etype]);

                return (
                  <div
                    key={etype}
                    className="overflow-hidden rounded-lg border border-[#252F3D] bg-[#080F1D]"
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpanded(etype)}
                      className="flex w-full items-center justify-between px-4 py-3 text-left text-sm text-[#F4F3EF] hover:bg-[#101827]"
                    >
                      <span>
                        {info?.name ?? etype}{" "}
                        <code className="ml-1 rounded bg-[#101827] px-1.5 py-0.5 text-xs text-[#AAB7C8]">
                          {etype}
                        </code>
                      </span>
                      <span className="ml-4 text-xs text-[#929CAB]">
                        {state.filename
                          ? `Uploaded · ${state.status}`
                          : state.markProvidedDemo
                            ? "Marked provided (demo)"
                            : isOpen
                              ? "▾"
                              : "▸"}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="space-y-3 border-t border-[#252F3D] bg-[#030509]/50 p-4">
                        <p className="text-xs text-[#929CAB]">
                          {info?.description ?? ""}
                        </p>

                        <div>
                          <label
                            htmlFor={`up-${etype}`}
                            className="mb-1 block text-xs text-[#D9E0E8]"
                          >
                            Upload for {etype}
                          </label>
                          <input
                            id={`up-${etype}`}
                            type="file"
                            onChange={(e) => handleFileUpload(etype, e)}
                            className="block w-full rounded-lg border border-[#252F3D] bg-[#101827] px-3 py-2 text-xs text-[#D9E0E8] file:mr-3 file:rounded file:border-0 file:bg-[#315D91] file:px-3 file:py-1 file:text-xs file:text-[#F4F3EF]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`title-${etype}`}
                            className="mb-1 block text-xs text-[#D9E0E8]"
                          >
                            Title / label
                          </label>
                          <input
                            id={`title-${etype}`}
                            type="text"
                            value={state.title}
                            onChange={(e) =>
                              handleTitleChange(etype, e.target.value)
                            }
                            className="w-full rounded-lg border border-[#252F3D] bg-[#101827] px-3 py-1.5 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                          />
                        </div>

                        {state.filename && state.status ? (
                          <div className="rounded-lg border border-[#252F3D] bg-[#101827] p-3 text-xs">
                            <p className="text-[#F4F3EF]">
                              Validation status:{" "}
                              <strong className="font-semibold text-[#C8A96B]">
                                {state.status}
                              </strong>{" "}
                              · technical signal:{" "}
                              {(state.technicalScore ?? 0).toFixed(2)}
                            </p>
                            {state.notes.map((note, idx) => (
                              <p key={idx} className="mt-1 text-[#929CAB]">
                                • {note}
                              </p>
                            ))}
                          </div>
                        ) : (
                          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#D9E0E8]">
                            <input
                              type="checkbox"
                              checked={state.markProvidedDemo}
                              onChange={(e) =>
                                handleMarkProvidedChange(
                                  etype,
                                  e.target.checked
                                )
                              }
                              className="h-4 w-4 accent-[#C8A96B]"
                            />
                            Mark as provided (no file – demo only)
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3 · Score Claim */}
          <section className="mt-10">
            <h2 className="font-[family-name:var(--font-serif-display)] text-2xl font-medium text-[#C8A96B]">
              3 · Score Claim
            </h2>

            <button
              type="button"
              onClick={handleRunScoring}
              className="mt-4 cursor-pointer rounded-[14px] border border-[#AAB7C8] bg-gradient-to-r from-[#315D91] to-[#6550A0] px-5 py-2.5 text-sm font-medium text-[#F4F3EF] transition hover:opacity-95"
            >
              Run Claim-to-Proof Scoring
            </button>

            {output ? (
              <div className="mt-6 space-y-6">
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
                  Score computed:{" "}
                  <strong className="font-semibold">
                    {output.score.overall_score} / 100
                  </strong>{" "}
                  →{" "}
                  <strong className="font-semibold">
                    {output.score.decision_band}
                  </strong>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-[14px] border border-[#252F3D] bg-[#080F1D] p-4">
                    <p className="text-xs text-[#929CAB]">Overall Score</p>
                    <p className="mt-1 font-[family-name:var(--font-serif-metric)] text-4xl text-[#C8A96B]">
                      {output.score.overall_score}
                    </p>
                  </div>
                  <div className="rounded-[14px] border border-[#252F3D] bg-[#080F1D] p-4">
                    <p className="text-xs text-[#929CAB]">Decision Band</p>
                    <p className="mt-1 font-[family-name:var(--font-serif-metric)] text-4xl text-[#C8A96B]">
                      {output.score.decision_band}
                    </p>
                  </div>
                  <div className="rounded-[14px] border border-[#252F3D] bg-[#080F1D] p-4">
                    <p className="text-xs text-[#929CAB]">Evidence Coverage</p>
                    <p className="mt-1 font-[family-name:var(--font-serif-metric)] text-4xl text-[#C8A96B]">
                      {Math.round(output.score.evidence_coverage * 100)}%
                    </p>
                  </div>
                </div>

                {/* Dimension breakdown */}
                <div>
                  <h3 className="font-[family-name:var(--font-serif-display)] text-xl font-medium text-[#C8A96B]">
                    Dimension breakdown
                  </h3>
                  <div className="mt-3 space-y-3">
                    {output.score.dimension_scores.map((d) => (
                      <div
                        key={d.dimension}
                        className="rounded-lg border border-[#252F3D] bg-[#080F1D] p-4 text-sm"
                      >
                        <p className="text-[#F4F3EF]">
                          <strong className="font-semibold">
                            {d.dimension}
                          </strong>{" "}
                          (w={d.weight.toFixed(2)}) → raw{" "}
                          {d.raw_score.toFixed(2)} · weighted{" "}
                          {d.weighted_score.toFixed(3)}
                        </p>
                        <p className="mt-1 text-xs text-[#929CAB]">
                          {d.rationale}
                        </p>
                        {d.missing_items.length > 0 && (
                          <div className="mt-2 rounded border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                            Missing: {d.missing_items.join(", ")}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Technical feasibility notes */}
                {output.score.technical_feasibility_notes.length > 0 && (
                  <div>
                    <h3 className="font-[family-name:var(--font-serif-display)] text-xl font-medium text-[#C8A96B]">
                      Technical feasibility notes
                    </h3>
                    <div className="mt-3 space-y-2">
                      {output.score.technical_feasibility_notes.map(
                        (note, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-sky-500/40 bg-sky-950/30 px-4 py-3 text-sm text-sky-100"
                          >
                            {note}
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Public-research detectability caution */}
                <div>
                  <h3 className="font-[family-name:var(--font-serif-display)] text-xl font-medium text-[#C8A96B]">
                    Public-research detectability caution
                  </h3>
                  <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">
                    {output.detectNote.public_research_note}
                  </div>
                  <p className="mt-2 text-xs text-[#929CAB]">
                    {output.detectNote.recommendation}
                  </p>
                </div>

                {/* Recommendations */}
                <div>
                  <h3 className="font-[family-name:var(--font-serif-display)] text-xl font-medium text-[#C8A96B]">
                    Recommendations
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-[#D9E0E8]">
                    {output.score.recommendations.map((rec, idx) => (
                      <li key={idx}>• {rec}</li>
                    ))}
                  </ul>
                </div>

                {/* Report downloads */}
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        output.markdownReport,
                        "vendorproof_report.md",
                        "text/markdown"
                      )
                    }
                    className="cursor-pointer rounded-[14px] border border-[#AAB7C8] bg-gradient-to-r from-[#315D91] to-[#6550A0] px-4 py-2 text-sm text-[#F4F3EF] transition hover:opacity-95"
                  >
                    Download Markdown Report
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        output.htmlReport,
                        "vendorproof_report.html",
                        "text/html"
                      )
                    }
                    className="cursor-pointer rounded-[14px] border border-[#AAB7C8] bg-gradient-to-r from-[#315D91] to-[#6550A0] px-4 py-2 text-sm text-[#F4F3EF] transition hover:opacity-95"
                  >
                    Download HTML Report (Cloud Dynasty styled)
                  </button>
                </div>

                {/* Evidence Request Package */}
                <div>
                  <h3 className="font-[family-name:var(--font-serif-display)] text-xl font-medium text-[#C8A96B]">
                    Evidence Request Package (for vendor follow-up)
                  </h3>
                  <pre className="mt-3 max-h-96 overflow-auto rounded-lg border border-[#252F3D] bg-[#080F1D] p-4 text-xs text-[#D9E0E8]">
                    {JSON.stringify(output.evidenceRequest, null, 2)}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-sky-500/40 bg-sky-950/30 px-4 py-3 text-sm text-sky-100">
                Configure the claim and evidence above, then click{" "}
                <strong className="font-semibold">
                  Run Claim-to-Proof Scoring
                </strong>
                .
              </div>
            )}
          </section>

          <hr className="my-10 border-[#252F3D]" />
          <footer className="pb-6 text-xs text-[#929CAB]">
            VENDORPROOF AI · Cloud Dynasty · Decision-support only · Not legal
            advice or certification
          </footer>
        </div>
      </main>
    </div>
  );
}
