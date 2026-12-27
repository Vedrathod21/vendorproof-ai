import { useEffect, useMemo, useState } from "react";
import {
  scoreClaim,
  type AuditEventType,
  type SavedReview,
  type VendorClaim,
} from "../vendorproof";
import { formatFrameworkLabel } from "./ui";

interface CopilotViewProps {
  activeClaim: VendorClaim;
  registry: SavedReview[];
  onLogAudit: (
    event_type: AuditEventType,
    target_id: string,
    target_label: string,
    summary: string
  ) => void;
}

interface CopilotResponse {
  answer: string;
  model: string;
  generatedAt: string;
  disclaimer: string;
}

const PRESET_QUESTIONS = [
  "Explain the score breakdown, missing evidence, and any mandatory decision gates.",
  "Draft 5 concrete technical follow-up questions for this vendor's engineering team.",
  "Analyze residual watermarking and detectability risks for this claim's modalities.",
  "Recommend compensating controls before conditional approval.",
];

export function CopilotView({
  activeClaim,
  registry,
  onLogAudit,
}: CopilotViewProps) {
  const [selectedId, setSelectedId] = useState(activeClaim.id);
  const [question, setQuestion] = useState(PRESET_QUESTIONS[0]);
  const [excerpt, setExcerpt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<CopilotResponse | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { copilotAvailable?: boolean } | null) => {
        if (active && data) setAvailable(Boolean(data.copilotAvailable));
      })
      .catch(() => {
        if (active) setAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const options = useMemo(() => {
    const seen = new Set<string>([activeClaim.id]);
    const list: Array<{ id: string; label: string; claim: VendorClaim }> = [
      {
        id: activeClaim.id,
        label: `${activeClaim.vendor_name} — ${activeClaim.product_or_service} (Active)`,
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
    options.find((o) => o.id === selectedId)?.claim ?? activeClaim;
  const selectedScore = useMemo(
    () => scoreClaim(selectedClaim),
    [selectedClaim]
  );

  const handleAnalyze = async () => {
    if (!question.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResponse(null);

    const scoreSummary = [
      `Score: ${selectedScore.overall_score.toFixed(1)}/100`,
      `Band: ${selectedScore.decision_band} (uncapped: ${selectedScore.uncapped_band})`,
      `Coverage: ${Math.round(selectedScore.evidence_coverage * 100)}%`,
      `Primary lens: ${formatFrameworkLabel(selectedScore.framework_alignment.primary)}`,
      selectedScore.gate_flags.length > 0
        ? `Gates: ${selectedScore.gate_flags.map((g) => g.code).join(", ")}`
        : "Gates: none",
      `Dimensions: ${selectedScore.dimension_scores
        .map((d) => `${d.dimension}=${Math.round(d.raw_score * 100)}%`)
        .join(", ")}`,
    ].join(" | ");

    try {
      const res = await fetch("/api/copilot/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorName: selectedClaim.vendor_name,
          product: selectedClaim.product_or_service,
          category: selectedClaim.claim_category,
          claimStatement: selectedClaim.claim_statement,
          scoreSummary,
          question: question.trim(),
          evidenceExcerpt: excerpt.trim(),
        }),
      });

      const payload = (await res.json()) as Partial<CopilotResponse> & {
        error?: string;
      };
      if (!res.ok) {
        setError(payload.error || `Request failed (HTTP ${res.status}).`);
        return;
      }
      if (!payload.answer) {
        setError("Server returned an empty response.");
        return;
      }

      const full: CopilotResponse = {
        answer: payload.answer,
        model: payload.model || "gemini-helium",
        generatedAt: payload.generatedAt || new Date().toISOString(),
        disclaimer:
          payload.disclaimer ||
          "AI-generated decision support only. Verify against primary evidence.",
      };
      setResponse(full);
      onLogAudit(
        "claim_analyzed",
        selectedClaim.id,
        selectedClaim.vendor_name,
        `AI Copilot analyzed review (${question.trim().slice(0, 60)})`
      );
    } catch {
      setError("Network error while reaching the AI Compliance Copilot server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="rounded-md border border-[#1E293B] bg-[#080F1D] p-4 text-xs text-[#929CAB]">
        Server-side Compliance Copilot powered by Gemini. Vendor claims and
        pasted artifacts are wrapped as untrusted data to reduce prompt
        injection risk. AI output never certifies compliance or overrides human
        reviewers.
        {available === false && (
          <span className="ml-2 text-amber-300">
            Configure GEMINI_API_KEY in Settings &gt; Secrets to enable live
            responses.
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        {/* Input panel */}
        <section className="space-y-5 rounded-md border border-[#1E293B] bg-[#080F1D] p-5 xl:col-span-5">
          <div>
            <h2 className="text-2xl font-medium text-[#C8A96B]">
              Analysis Context
            </h2>
            <p className="mt-0.5 text-xs text-[#929CAB]">
              Select a vendor review dossier and ask a targeted compliance
              question.
            </p>
          </div>

          <div>
            <label
              htmlFor="copilot-claim"
              className="mb-1.5 block text-xs text-[#D9E0E8]"
            >
              Vendor review dossier
            </label>
            <select
              id="copilot-claim"
              value={selectedClaim.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-[#929CAB]">
              Score:{" "}
              <span className="font-[family-name:var(--font-mono)] tabular-nums text-[#C8A96B]">
                {selectedScore.overall_score.toFixed(1)}
              </span>{" "}
              · {selectedScore.decision_band} ·{" "}
              {Math.round(selectedScore.evidence_coverage * 100)}% coverage
            </p>
          </div>

          <div>
            <span className="mb-1.5 block text-xs text-[#D9E0E8]">
              Suggested prompts
            </span>
            <div className="space-y-1.5">
              {PRESET_QUESTIONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQuestion(preset)}
                  className="block w-full cursor-pointer rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-left text-xs text-[#D9E0E8] transition-colors hover:border-[#C8A96B]/70 hover:text-[#F4F3EF]"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="copilot-question"
              className="mb-1.5 block text-xs text-[#D9E0E8]"
            >
              Reviewer question
            </label>
            <textarea
              id="copilot-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="copilot-excerpt"
              className="mb-1.5 block text-xs text-[#D9E0E8]"
            >
              Optional untrusted evidence excerpt
            </label>
            <textarea
              id="copilot-excerpt"
              rows={4}
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="Paste relevant vendor whitepaper or robustness report excerpt..."
              className="w-full rounded-md border border-[#1E293B] bg-[#030509] p-3 font-[family-name:var(--font-mono)] text-xs text-[#D9E0E8] placeholder:text-[#929CAB]/60 focus:border-[#C8A96B] focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={loading || !question.trim()}
            onClick={handleAnalyze}
            className="w-full cursor-pointer rounded-md bg-[#C8A96B] px-4 py-2.5 text-xs font-semibold text-[#030509] transition-colors hover:bg-[#d8bc82] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Analyzing…" : "Run Copilot Analysis"}
          </button>
        </section>

        {/* Response panel */}
        <section className="rounded-md border border-[#1E293B] bg-[#080F1D] xl:col-span-7">
          <div className="flex items-baseline justify-between border-b border-[#1E293B] px-5 py-4">
            <h2 className="text-2xl font-medium text-[#C8A96B]">
              Copilot Analysis
            </h2>
            {response && (
              <span className="font-[family-name:var(--font-mono)] text-[11px] text-[#929CAB]">
                {response.model} · {response.generatedAt.slice(11, 19)} UTC
              </span>
            )}
          </div>

          <div className="p-5">
            {error && (
              <div className="rounded-md border border-red-500/35 bg-red-950/25 px-4 py-3 text-xs text-red-200">
                {error}
              </div>
            )}

            {!error && loading && (
              <div className="space-y-3 py-8">
                <div className="h-3 w-2/3 animate-pulse rounded bg-[#101827]" />
                <div className="h-3 w-full animate-pulse rounded bg-[#101827]" />
                <div className="h-3 w-5/6 animate-pulse rounded bg-[#101827]" />
              </div>
            )}

            {!error && !loading && !response && (
              <div className="py-12 text-center text-sm text-[#929CAB]">
                Select a vendor review and click{" "}
                <strong className="font-medium text-[#D9E0E8]">
                  Run Copilot Analysis
                </strong>{" "}
                to generate grounded compliance findings and follow-up
                questions.
              </div>
            )}

            {!error && !loading && response && (
              <div className="space-y-5">
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#F4F3EF]">
                  {response.answer}
                </div>
                <p className="border-t border-[#1E293B] pt-4 text-xs italic text-[#929CAB]">
                  {response.disclaimer}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
