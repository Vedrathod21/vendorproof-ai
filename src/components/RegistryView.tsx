import { useMemo, useState } from "react";
import {
  CLAIM_CATEGORIES,
  EvidenceStatus,
  isAcceptedEvidenceStatus,
  isEvidenceExpired,
  type SavedReview,
  type VendorClaim,
} from "../vendorproof";
import {
  bandTextColor,
  formatFrameworkLabel,
  formatShortDate,
} from "./ui";

interface RegistryViewProps {
  reviews: SavedReview[];
  onOpenReview: (claim: VendorClaim) => void;
  onDeleteReview: (id: string) => void;
  onResetSamples: () => void;
  onNewReview: () => void;
}

const BAND_FILTERS = [
  "ALL",
  "APPROVE",
  "CONDITIONAL",
  "REMEDIATE",
  "REJECT",
] as const;

const DIMENSION_LABELS: Record<string, string> = {
  presence: "Evidence Presence",
  technical_depth: "Technical Depth",
  robustness: "Robustness Proof",
  independent_assurance: "Independent Assurance",
  limitation_disclosure: "Limitation Disclosure",
  governance_traceability: "Governance Traceability",
};

export function RegistryView({
  reviews,
  onOpenReview,
  onDeleteReview,
  onResetSamples,
  onNewReview,
}: RegistryViewProps) {
  const [search, setSearch] = useState("");
  const [bandFilter, setBandFilter] =
    useState<(typeof BAND_FILTERS)[number]>("ALL");
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const comparedReviews = useMemo(
    () => reviews.filter((r) => compareIds.includes(r.id)),
    [reviews, compareIds]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (bandFilter !== "ALL" && r.score.decision_band !== bandFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.claim.vendor_name.toLowerCase().includes(q) ||
        r.claim.product_or_service.toLowerCase().includes(q) ||
        r.claim.claim_category.toLowerCase().includes(q)
      );
    });
  }, [reviews, search, bandFilter]);

  const stats = useMemo(() => {
    const total = reviews.length;
    const avg =
      total > 0
        ? reviews.reduce((sum, r) => sum + r.score.overall_score, 0) / total
        : 0;
    const approvedOrCond = reviews.filter(
      (r) =>
        r.score.decision_band === "APPROVE" ||
        r.score.decision_band === "CONDITIONAL"
    ).length;
    const openGaps = reviews.reduce((sum, r) => {
      const presence = r.score.dimension_scores.find(
        (d) => d.dimension === "presence"
      );
      return sum + (presence?.missing_items.length ?? 0);
    }, 0);
    return { total, avg, approvedOrCond, openGaps };
  }, [reviews]);

  const allDimensionKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const r of comparedReviews) {
      for (const d of r.score.dimension_scores) {
        keys.add(d.dimension);
      }
    }
    return Array.from(keys);
  }, [comparedReviews]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Portfolio Summary Strip */}
      <div className="grid grid-cols-2 border border-[#1E293B] bg-[#080F1D] lg:grid-cols-4">
        <div className="border-b border-r border-[#1E293B] p-5 lg:border-b-0">
          <p className="text-xs text-[#929CAB]">Saved Reviews</p>
          <p className="mt-2 font-[family-name:var(--font-mono)] text-3xl tabular-nums text-[#F4F3EF]">
            {stats.total}
          </p>
        </div>
        <div className="border-b border-[#1E293B] p-5 lg:border-b-0 lg:border-r">
          <p className="text-xs text-[#929CAB]">Mean Score</p>
          <p className="mt-2 font-[family-name:var(--font-mono)] text-3xl tabular-nums text-[#C8A96B]">
            {stats.avg.toFixed(1)}
          </p>
        </div>
        <div className="border-r border-[#1E293B] p-5">
          <p className="text-xs text-[#929CAB]">Approve / Conditional</p>
          <p className="mt-2 font-[family-name:var(--font-mono)] text-3xl tabular-nums text-[#F4F3EF]">
            {stats.approvedOrCond}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#929CAB]">Open Evidence Gaps</p>
          <p className="mt-2 font-[family-name:var(--font-mono)] text-3xl tabular-nums text-[#F4F3EF]">
            {stats.openGaps}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search vendor, product, or category..."
          aria-label="Search vendor reviews"
          className="w-full rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-sm text-[#F4F3EF] placeholder:text-[#929CAB]/70 sm:max-w-xs focus:border-[#C8A96B] focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-3">
          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="cursor-pointer whitespace-nowrap text-xs text-[#C8A96B] underline-offset-4 hover:underline"
            >
              Clear compare ({compareIds.length}/3)
            </button>
          )}

          <div className="flex items-center gap-0.5 rounded-md border border-[#1E293B] bg-[#080F1D] p-0.5 text-xs">
            {BAND_FILTERS.map((band) => (
              <button
                key={band}
                type="button"
                onClick={() => setBandFilter(band)}
                className={`cursor-pointer whitespace-nowrap rounded px-2.5 py-1.5 font-medium transition-colors ${
                  bandFilter === band
                    ? "bg-[#101827] text-[#C8A96B]"
                    : "text-[#929CAB] hover:text-[#D9E0E8]"
                }`}
              >
                {band === "ALL" ? "All" : band.charAt(0) + band.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onResetSamples}
            className="cursor-pointer whitespace-nowrap text-xs text-[#929CAB] underline-offset-4 hover:text-[#F4F3EF] hover:underline"
          >
            Restore samples
          </button>
        </div>
      </div>

      {/* Table */}
      <section className="overflow-hidden rounded-md border border-[#1E293B] bg-[#080F1D]">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm text-[#D9E0E8]">
              {reviews.length === 0
                ? "No vendor compliance reviews saved yet."
                : "No reviews match your current search or decision band filter."}
            </p>
            <div className="mt-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={onNewReview}
                className="cursor-pointer rounded-md bg-[#C8A96B] px-4 py-2 text-xs font-semibold text-[#030509] hover:bg-[#d8bc82]"
              >
                New Claim Review
              </button>
              {reviews.length === 0 && (
                <button
                  type="button"
                  onClick={onResetSamples}
                  className="cursor-pointer rounded-md border border-[#1E293B] px-4 py-2 text-xs text-[#D9E0E8] hover:border-[#C8A96B]"
                >
                  Load sample dossiers
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs font-medium text-[#929CAB]">
                  <th className="w-10 px-4 py-3 text-center">Cmp</th>
                  <th className="px-4 py-3">Vendor & Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Primary Lens</th>
                  <th className="px-4 py-3 text-right">Coverage</th>
                  <th className="px-4 py-3 text-right">Score</th>
                  <th className="px-4 py-3">Band</th>
                  <th className="px-4 py-3 text-right">Scored</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                {filtered.map((r) => {
                  const catTitle =
                    CLAIM_CATEGORIES[r.claim.claim_category]?.title ??
                    r.claim.claim_category;
                  const checked = compareIds.includes(r.id);
                  return (
                    <tr
                      key={r.id}
                      className={`transition-colors hover:bg-[#0D1526] ${
                        checked ? "bg-[#101827]/70" : ""
                      }`}
                    >
                      <td className="px-4 py-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCompare(r.id)}
                          aria-label={`Compare ${r.claim.vendor_name}`}
                          className="h-3.5 w-3.5 cursor-pointer accent-[#C8A96B]"
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#F4F3EF]">
                          {r.claim.vendor_name}
                        </p>
                        <p className="text-xs text-[#929CAB]">
                          {r.claim.product_or_service}
                        </p>
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3.5 text-xs text-[#D9E0E8]">
                        {catTitle}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#AAB7C8]">
                        {formatFrameworkLabel(r.score.framework_alignment.primary)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-[family-name:var(--font-mono)] text-xs tabular-nums text-[#D9E0E8]">
                        {Math.round(r.score.evidence_coverage * 100)}%
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-[family-name:var(--font-mono)] text-sm font-medium tabular-nums text-[#C8A96B]">
                        {r.score.overall_score.toFixed(1)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3.5 text-xs font-semibold ${bandTextColor(
                          r.score.decision_band
                        )}`}
                      >
                        {r.score.decision_band}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-[family-name:var(--font-mono)] text-xs tabular-nums text-[#929CAB]">
                        {formatShortDate(r.updated_at)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right text-xs">
                        <button
                          type="button"
                          onClick={() => onOpenReview(r.claim)}
                          className="mr-3 cursor-pointer text-[#C8A96B] underline-offset-4 hover:underline"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteReview(r.id)}
                          className="cursor-pointer text-[#929CAB] underline-offset-4 hover:text-red-400 hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Side-by-Side Vendor Comparison */}
      {comparedReviews.length >= 2 && (
        <section className="overflow-hidden rounded-md border border-[#C8A96B]/40 bg-[#080F1D]">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#1E293B] px-5 py-4">
            <div>
              <h2 className="text-2xl font-medium text-[#C8A96B]">
                Vendor Comparison
              </h2>
              <p className="mt-0.5 text-xs text-[#929CAB]">
                Side-by-side comparison of {comparedReviews.length} selected
                vendor compliance reviews (select up to 3).
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#1E293B] text-[#929CAB]">
                  <th className="w-52 px-5 py-3 font-medium">Criterion</th>
                  {comparedReviews.map((r) => (
                    <th key={r.id} className="px-4 py-3 font-medium text-[#F4F3EF]">
                      <span className="block text-sm">{r.claim.vendor_name}</span>
                      <span className="block text-[11px] font-normal text-[#929CAB]">
                        {r.claim.product_or_service}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                <tr>
                  <td className="px-5 py-2.5 text-[#AAB7C8]">Overall Score</td>
                  {comparedReviews.map((r) => (
                    <td
                      key={r.id}
                      className="px-4 py-2.5 font-[family-name:var(--font-mono)] text-sm font-semibold tabular-nums text-[#C8A96B]"
                    >
                      {r.score.overall_score.toFixed(1)} / 100
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-2.5 text-[#AAB7C8]">Decision Band</td>
                  {comparedReviews.map((r) => (
                    <td
                      key={r.id}
                      className={`px-4 py-2.5 font-semibold ${bandTextColor(
                        r.score.decision_band
                      )}`}
                    >
                      {r.score.decision_band}
                      {r.score.uncapped_band &&
                        r.score.uncapped_band !== r.score.decision_band && (
                          <span className="ml-2 font-normal text-[#929CAB]">
                            (capped from {r.score.uncapped_band})
                          </span>
                        )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-2.5 text-[#AAB7C8]">Required Coverage</td>
                  {comparedReviews.map((r) => (
                    <td
                      key={r.id}
                      className="px-4 py-2.5 font-[family-name:var(--font-mono)] tabular-nums text-[#F4F3EF]"
                    >
                      {Math.round(r.score.evidence_coverage * 100)}%
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-2.5 text-[#AAB7C8]">Active Gate Flags</td>
                  {comparedReviews.map((r) => (
                    <td key={r.id} className="px-4 py-2.5 text-[#D9E0E8]">
                      {(r.score.gate_flags ?? []).length === 0 ? (
                        <span className="text-emerald-300">None</span>
                      ) : (
                        <span className="text-amber-300">
                          {(r.score.gate_flags ?? []).map((g) => g.code).join(", ")}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-2.5 text-[#AAB7C8]">
                    Evidence (Valid / Expired / Rejected)
                  </td>
                  {comparedReviews.map((r) => {
                    const valid = r.claim.evidence.filter(
                      (e) =>
                        isAcceptedEvidenceStatus(e.status) &&
                        !isEvidenceExpired(e)
                    ).length;
                    const expired = r.claim.evidence.filter(
                      (e) =>
                        isAcceptedEvidenceStatus(e.status) &&
                        isEvidenceExpired(e)
                    ).length;
                    const rejected = r.claim.evidence.filter(
                      (e) => e.status === EvidenceStatus.REJECTED
                    ).length;
                    return (
                      <td
                        key={r.id}
                        className="px-4 py-2.5 font-[family-name:var(--font-mono)] tabular-nums text-[#D9E0E8]"
                      >
                        {valid} / {expired} / {rejected}
                      </td>
                    );
                  })}
                </tr>
                {allDimensionKeys.map((dimKey) => (
                  <tr key={dimKey}>
                    <td className="px-5 py-2.5 text-[#929CAB]">
                      {DIMENSION_LABELS[dimKey] ?? dimKey}
                    </td>
                    {comparedReviews.map((r) => {
                      const d = r.score.dimension_scores.find(
                        (item) => item.dimension === dimKey
                      );
                      return (
                        <td
                          key={r.id}
                          className="px-4 py-2.5 font-[family-name:var(--font-mono)] tabular-nums text-[#D9E0E8]"
                        >
                          {d ? `${Math.round(d.raw_score * 100)}%` : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
