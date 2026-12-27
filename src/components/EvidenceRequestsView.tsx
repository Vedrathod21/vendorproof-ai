import { useMemo, useState } from "react";
import {
  CLAIM_CATEGORIES,
  generateEvidenceRequest,
  generateVendorQuestionnaire,
  loadQuestionnaireResponses,
  renderQuestionnaireMarkdown,
  saveQuestionnaireResponses,
  scoreClaim,
  type QuestionResponseStatus,
  type QuestionnaireResponse,
  type SavedReview,
  type VendorClaim,
} from "../vendorproof";
import { downloadTextFile, formatFrameworkLabel } from "./ui";

interface EvidenceRequestsViewProps {
  activeClaim: VendorClaim;
  registry: SavedReview[];
}

const RESPONSE_STATUSES: QuestionResponseStatus[] = [
  "pending",
  "answered",
  "insufficient",
  "waived",
];

export function EvidenceRequestsView({
  activeClaim,
  registry,
}: EvidenceRequestsViewProps) {
  const [selectedId, setSelectedId] = useState<string>(activeClaim.id);
  const [tab, setTab] = useState<"evidence" | "questionnaire">("evidence");
  const [dueDate, setDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [copied, setCopied] = useState(false);
  const [allResponses, setAllResponses] = useState<
    Record<string, Record<string, QuestionnaireResponse>>
  >(() => loadQuestionnaireResponses());

  const claimOptions = useMemo(() => {
    const seen = new Set<string>([activeClaim.id]);
    const list: Array<{ id: string; label: string; claim: VendorClaim }> = [
      {
        id: activeClaim.id,
        label: `${activeClaim.vendor_name} — ${activeClaim.product_or_service} (Active draft)`,
        claim: activeClaim,
      },
    ];
    for (const r of registry) {
      if (!seen.has(r.claim.id)) {
        seen.add(r.claim.id);
        list.push({
          id: r.claim.id,
          label: `${r.claim.vendor_name} — ${r.claim.product_or_service}`,
          claim: r.claim,
        });
      }
    }
    return list;
  }, [activeClaim, registry]);

  const selectedClaim =
    claimOptions.find((o) => o.id === selectedId)?.claim ?? activeClaim;

  const pkg = useMemo(
    () => generateEvidenceRequest(selectedClaim),
    [selectedClaim]
  );

  const selectedScore = useMemo(
    () => scoreClaim(selectedClaim),
    [selectedClaim]
  );

  const questionnaire = useMemo(
    () => generateVendorQuestionnaire(selectedClaim, selectedScore),
    [selectedClaim, selectedScore]
  );

  const claimResponses = allResponses[selectedClaim.id] ?? {};

  const updateResponse = (
    itemId: string,
    patch: Partial<QuestionnaireResponse>
  ) => {
    setAllResponses((prev) => {
      const current = prev[selectedClaim.id]?.[itemId] ?? {
        status: "pending" as QuestionResponseStatus,
        answer_note: "",
        updated_at: new Date().toISOString(),
      };
      const next = {
        ...prev,
        [selectedClaim.id]: {
          ...(prev[selectedClaim.id] ?? {}),
          [itemId]: {
            ...current,
            ...patch,
            updated_at: new Date().toISOString(),
          },
        },
      };
      saveQuestionnaireResponses(next);
      return next;
    });
  };

  const completedCount = questionnaire.items.filter((item) => {
    const st = claimResponses[item.id]?.status;
    return st === "answered" || st === "waived";
  }).length;

  const displayedItems = onlyMissing
    ? pkg.required_items.filter((i) => i.status === "requested")
    : pkg.required_items;

  const cat = CLAIM_CATEGORIES[selectedClaim.claim_category];

  const briefText = useMemo(() => {
    const lines = [
      `Subject: AI Compliance Evidence Request — ${selectedClaim.vendor_name} (${selectedClaim.product_or_service})`,
      "",
      `Dear ${selectedClaim.vendor_name} Security & Compliance Team,`,
      "",
      `As part of our vendor AI due diligence review under ${formatFrameworkLabel(cat?.primary_framework)}, we are verifying the following compliance claim:`,
      `"${selectedClaim.claim_statement}"`,
      "",
      `Please provide the requested supporting artifacts by ${dueDate}:`,
      "",
    ];

    const missing = pkg.required_items.filter((i) => i.status === "requested");
    if (missing.length === 0) {
      lines.push(
        "All baseline required evidence types are currently marked as provided. Please share updated versions or independent audit reports where applicable."
      );
    } else {
      missing.forEach((item, idx) => {
        lines.push(
          `${idx + 1}. ${item.name} (${item.evidence_type})`,
          `   Description: ${item.description}`,
          `   Preferred formats: ${item.preferred_formats.join(", ")}`,
          ""
        );
      });
    }

    lines.push(
      pkg.instructions,
      "",
      "Best regards,",
      "AI Governance & Procurement Review"
    );
    return lines.join("\n");
  }, [selectedClaim, cat, dueDate, pkg]);

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(
        tab === "evidence"
          ? briefText
          : renderQuestionnaireMarkdown(questionnaire, claimResponses)
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadJson = () => {
    const slug = (selectedClaim.vendor_name || "vendor")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");
    if (tab === "evidence") {
      downloadTextFile(
        JSON.stringify({ ...pkg, requested_due_date: dueDate }, null, 2),
        `${slug}_evidence_request.json`,
        "application/json"
      );
    } else {
      downloadTextFile(
        JSON.stringify(
          { ...questionnaire, responses: claimResponses },
          null,
          2
        ),
        `${slug}_questionnaire.json`,
        "application/json"
      );
    }
  };

  const handleDownloadQuestionnaireMd = () => {
    const slug = (selectedClaim.vendor_name || "vendor")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");
    downloadTextFile(
      renderQuestionnaireMarkdown(questionnaire, claimResponses),
      `${slug}_questionnaire.md`,
      "text/markdown"
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#1E293B] pb-5 lg:flex-row lg:items-end">
        <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="req-claim-select"
              className="mb-1.5 block text-xs text-[#D9E0E8]"
            >
              Vendor review dossier
            </label>
            <select
              id="req-claim-select"
              value={selectedClaim.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
            >
              {claimOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="req-due-date"
              className="mb-1.5 block text-xs text-[#D9E0E8]"
            >
              Target vendor response date
            </label>
            <input
              id="req-due-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 font-[family-name:var(--font-mono)] text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyBrief}
            className="cursor-pointer whitespace-nowrap rounded-md bg-[#C8A96B] px-4 py-2 text-xs font-semibold text-[#030509] transition-colors hover:bg-[#d8bc82]"
          >
            {copied
              ? "Copied"
              : tab === "evidence"
              ? "Copy Request Brief"
              : "Copy Questionnaire"}
          </button>
          {tab === "questionnaire" && (
            <button
              type="button"
              onClick={handleDownloadQuestionnaireMd}
              className="cursor-pointer whitespace-nowrap rounded-md border border-[#1E293B] bg-[#080F1D] px-4 py-2 text-xs font-medium text-[#D9E0E8] transition-colors hover:border-[#C8A96B]"
            >
              Export MD
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadJson}
            className="cursor-pointer whitespace-nowrap rounded-md border border-[#1E293B] bg-[#080F1D] px-4 py-2 text-xs font-medium text-[#D9E0E8] transition-colors hover:border-[#C8A96B]"
          >
            Export JSON
          </button>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="flex items-center gap-1 rounded-md border border-[#1E293B] bg-[#080F1D] p-1 text-xs w-fit">
        <button
          type="button"
          onClick={() => setTab("evidence")}
          className={`cursor-pointer whitespace-nowrap rounded px-4 py-1.5 font-medium transition-colors ${
            tab === "evidence"
              ? "bg-[#101827] text-[#C8A96B]"
              : "text-[#929CAB] hover:text-[#D9E0E8]"
          }`}
        >
          Evidence Request ({pkg.missing_count} missing)
        </button>
        <button
          type="button"
          onClick={() => setTab("questionnaire")}
          className={`cursor-pointer whitespace-nowrap rounded px-4 py-1.5 font-medium transition-colors ${
            tab === "questionnaire"
              ? "bg-[#101827] text-[#C8A96B]"
              : "text-[#929CAB] hover:text-[#D9E0E8]"
          }`}
        >
          Vendor Questionnaire ({completedCount}/{questionnaire.items.length})
        </button>
      </div>

      {tab === "evidence" ? (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
          <section className="rounded-md border border-[#1E293B] bg-[#080F1D] xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] px-5 py-4">
              <div>
                <h2 className="text-2xl font-medium text-[#C8A96B]">
                  Evidence Checklist
                </h2>
                <p className="mt-0.5 text-xs text-[#929CAB]">
                  {pkg.missing_count} missing of {pkg.required_items.length}{" "}
                  required artifacts · {cat?.title}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-md border border-[#1E293B] bg-[#030509] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setOnlyMissing(true)}
                  className={`cursor-pointer whitespace-nowrap rounded px-3 py-1 transition-colors ${
                    onlyMissing
                      ? "bg-[#101827] text-[#F4F3EF]"
                      : "text-[#929CAB] hover:text-[#D9E0E8]"
                  }`}
                >
                  Missing only
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyMissing(false)}
                  className={`cursor-pointer whitespace-nowrap rounded px-3 py-1 transition-colors ${
                    !onlyMissing
                      ? "bg-[#101827] text-[#F4F3EF]"
                      : "text-[#929CAB] hover:text-[#D9E0E8]"
                  }`}
                >
                  All required
                </button>
              </div>
            </div>

            {displayedItems.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-[#D9E0E8]">
                  No missing required artifacts for this claim.
                </p>
                <p className="mt-1 text-xs text-[#929CAB]">
                  Switch to “All required” to inspect supplied evidence types.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#1E293B]">
                {displayedItems.map((item) => (
                  <div key={item.evidence_type} className="px-5 py-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <p className="text-sm font-medium text-[#F4F3EF]">
                        {item.name}
                      </p>
                      <span
                        className={`shrink-0 text-xs ${
                          item.status === "provided"
                            ? "text-emerald-300"
                            : "text-amber-300"
                        }`}
                      >
                        {item.status === "provided" ? "Provided" : "Requested"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#929CAB]">
                      {item.description}
                    </p>
                    <p className="mt-1.5 text-xs text-[#AAB7C8]">
                      <span className="font-[family-name:var(--font-mono)]">
                        {item.evidence_type}
                      </span>
                      <span aria-hidden="true" className="mx-2 text-[#929CAB]">
                        ·
                      </span>
                      <span>Formats: {item.preferred_formats.join(", ")}</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-md border border-[#1E293B] bg-[#080F1D] xl:col-span-5">
            <div className="border-b border-[#1E293B] px-5 py-4">
              <h2 className="text-2xl font-medium text-[#C8A96B]">
                Outreach Brief
              </h2>
              <p className="mt-0.5 text-xs text-[#929CAB]">
                Ready to copy into vendor procurement questionnaires or email.
              </p>
            </div>
            <div className="p-5">
              <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-md border border-[#1E293B] bg-[#030509] p-4 font-[family-name:var(--font-mono)] text-[11px] leading-relaxed text-[#D9E0E8]">
                {briefText}
              </pre>
            </div>
          </section>
        </div>
      ) : (
        <section className="rounded-md border border-[#1E293B] bg-[#080F1D]">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#1E293B] px-5 py-4">
            <div>
              <h2 className="text-2xl font-medium text-[#C8A96B]">
                Automated Due-Diligence Questionnaire
              </h2>
              <p className="mt-0.5 text-xs text-[#929CAB]">
                Dynamically derived from missing/expired/rejected evidence,
                claim-intelligence flags, active decision gates, and targeted
                frameworks. Responses persist locally.
              </p>
            </div>
            <span className="font-[family-name:var(--font-mono)] text-xs tabular-nums text-[#AAB7C8]">
              {completedCount}/{questionnaire.items.length} resolved
            </span>
          </div>

          <div className="divide-y divide-[#1E293B]">
            {questionnaire.items.map((item, idx) => {
              const resp = claimResponses[item.id] ?? {
                status: "pending" as QuestionResponseStatus,
                answer_note: "",
                updated_at: "",
              };
              return (
                <div key={item.id} className="space-y-3 px-5 py-4">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <p className="text-[11px] font-[family-name:var(--font-mono)] uppercase tracking-wider text-[#929CAB]">
                        Q{idx + 1} · {item.section} ·{" "}
                        <span
                          className={
                            item.mandatory ? "text-amber-300" : "text-[#AAB7C8]"
                          }
                        >
                          {item.mandatory ? "Mandatory" : "Optional"}
                        </span>{" "}
                        · {item.reference}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[#F4F3EF]">
                        {item.question}
                      </p>
                      <p className="mt-1 text-xs text-[#929CAB]">
                        {item.rationale}
                      </p>
                    </div>
                    <select
                      aria-label={`Status for question ${idx + 1}`}
                      value={resp.status}
                      onChange={(e) =>
                        updateResponse(item.id, {
                          status: e.target.value as QuestionResponseStatus,
                        })
                      }
                      className="shrink-0 rounded border border-[#1E293B] bg-[#0D1526] px-2.5 py-1.5 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                    >
                      {RESPONSE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.charAt(0).toUpperCase() + st.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <textarea
                    rows={2}
                    value={resp.answer_note}
                    onChange={(e) =>
                      updateResponse(item.id, { answer_note: e.target.value })
                    }
                    placeholder="Record vendor answer, artifact reference, or reviewer comment..."
                    className="w-full rounded-md border border-[#1E293B] bg-[#030509] px-3 py-2 text-xs text-[#D9E0E8] placeholder:text-[#929CAB]/60 focus:border-[#C8A96B] focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
