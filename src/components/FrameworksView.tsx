import { useMemo, useState } from "react";
import {
  CLAIM_CATEGORIES,
  EU_AI_ACT_ART50,
  ISO_42001_MAP,
  NIST_AI_RMF_MAP,
  getEvidenceCatalog,
} from "../vendorproof";

type FrameworkTab = "eu" | "nist" | "iso" | "catalog";

export function FrameworksView() {
  const catalog = useMemo(() => getEvidenceCatalog(), []);
  const [tab, setTab] = useState<FrameworkTab>("eu");
  const [search, setSearch] = useState("");

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.entries(catalog).filter(([key, item]) => {
      if (!q) return true;
      return (
        key.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [catalog, search]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Framework crosswalk views"
        className="flex flex-wrap gap-6 border-b border-[#1E293B]"
      >
        {(
          [
            ["eu", "EU AI Act Art. 50"],
            ["nist", "NIST AI RMF 1.0"],
            ["iso", "ISO/IEC 42001:2023"],
            ["catalog", `Evidence Catalog (${Object.keys(catalog).length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            type="button"
            onClick={() => setTab(id)}
            className={`cursor-pointer whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition-colors ${
              tab === id
                ? "border-[#C8A96B] text-[#C8A96B]"
                : "border-transparent text-[#929CAB] hover:text-[#F4F3EF]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "eu" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2 className="text-3xl font-medium text-[#C8A96B]">
                {EU_AI_ACT_ART50.title}
              </h2>
              <p className="mt-1 text-xs text-[#929CAB]">
                Applicable from{" "}
                <span className="font-[family-name:var(--font-mono)] text-[#D9E0E8]">
                  {EU_AI_ACT_ART50.applicable_from}
                </span>{" "}
                · Legacy system marking transition{" "}
                <span className="font-[family-name:var(--font-mono)] text-[#D9E0E8]">
                  {EU_AI_ACT_ART50.transition_marking}
                </span>
              </p>
            </div>
          </div>

          <section className="overflow-hidden rounded-md border border-[#1E293B] bg-[#080F1D]">
            <div className="divide-y divide-[#1E293B]">
              {EU_AI_ACT_ART50.provider_obligations.map((ob) => (
                <div key={ob.code} className="p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h3 className="text-xl font-medium text-[#F4F3EF]">
                      Article {ob.code}
                    </h3>
                    <span className="font-[family-name:var(--font-mono)] text-xs tabular-nums text-[#C8A96B]">
                      Weight {(ob.weight * 100).toFixed(0)}%
                    </span>
                  </div>
                  <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#D9E0E8]">
                    {ob.description}
                  </p>
                  {"notes" in ob && ob.notes && (
                    <p className="mt-2 text-xs text-amber-200/90">
                      Note: {ob.notes}
                    </p>
                  )}
                  <p className="mt-3 text-xs text-[#929CAB]">
                    Mapped artifacts:{" "}
                    <span className="font-[family-name:var(--font-mono)] text-[#AAB7C8]">
                      {ob.evidence_types.join(" · ")}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5">
            <h3 className="text-xl font-medium text-[#C8A96B]">
              Scoring Weights by Claim Category
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] text-[#929CAB]">
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 px-4">Required Evidence</th>
                    <th className="py-2.5 pl-4">Dimension Weights</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {Object.entries(CLAIM_CATEGORIES).map(([key, cat]) => (
                    <tr key={key}>
                      <td className="py-3 pr-4 align-top font-medium text-[#F4F3EF]">
                        {cat.title}
                      </td>
                      <td className="py-3 px-4 align-top font-[family-name:var(--font-mono)] text-[#AAB7C8]">
                        {cat.required_evidence.join(", ")}
                      </td>
                      <td className="py-3 pl-4 align-top font-[family-name:var(--font-mono)] tabular-nums text-[#D9E0E8]">
                        {Object.entries(cat.scoring_weights)
                          .map(([d, w]) => `${d}: ${(w * 100).toFixed(0)}%`)
                          .join(" · ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === "nist" && (
        <div className="space-y-5">
          <div>
            <h2 className="text-3xl font-medium text-[#C8A96B]">
              {NIST_AI_RMF_MAP.title}
            </h2>
            <p className="mt-1 text-xs text-[#929CAB]">
              Core risk functions mapped to vendor due-diligence evidence focus.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {Object.entries(NIST_AI_RMF_MAP.functions).map(([fn, data]) => (
              <section
                key={fn}
                className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5"
              >
                <h3 className="text-2xl font-medium text-[#C8A96B]">{fn}</h3>
                <p className="mt-1 text-xs text-[#AAB7C8]">
                  Subcategories: {data.relevant.join(" · ")}
                </p>
                <ul className="mt-3 space-y-1.5 border-t border-[#1E293B] pt-3 font-[family-name:var(--font-mono)] text-xs text-[#D9E0E8]">
                  {data.evidence_focus.map((ev) => (
                    <li key={ev}>— {ev}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}

      {tab === "iso" && (
        <div className="space-y-5">
          <div>
            <h2 className="text-3xl font-medium text-[#C8A96B]">
              {ISO_42001_MAP.title}
            </h2>
            <p className="mt-1 text-xs text-[#929CAB]">
              AI Management System clauses and supplier controls cross-walked to
              documentary evidence.
            </p>
          </div>

          <section className="overflow-hidden rounded-md border border-[#1E293B] bg-[#080F1D]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#1E293B] text-xs font-medium text-[#929CAB]">
                  <th className="w-28 px-5 py-3">Clause</th>
                  <th className="px-5 py-3">Requirement Focus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                {Object.entries(ISO_42001_MAP.key_clauses).map(
                  ([clause, desc]) => (
                    <tr key={clause}>
                      <td className="px-5 py-3 font-[family-name:var(--font-mono)] text-xs text-[#C8A96B]">
                        Clause {clause}
                      </td>
                      <td className="px-5 py-3 text-sm text-[#D9E0E8]">
                        {desc}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </section>

          <section className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5">
            <h3 className="text-xl font-medium text-[#C8A96B]">
              Primary Evidence Focus
            </h3>
            <p className="mt-2 font-[family-name:var(--font-mono)] text-xs leading-relaxed text-[#AAB7C8]">
              {ISO_42001_MAP.evidence_focus.join(" · ")}
            </p>
          </section>
        </div>
      )}

      {tab === "catalog" && (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="text-3xl font-medium text-[#C8A96B]">
              Evidence Artifact Catalog
            </h2>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter artifact types..."
              aria-label="Filter evidence catalog"
              className="w-full rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-sm text-[#F4F3EF] placeholder:text-[#929CAB]/70 sm:max-w-xs focus:border-[#C8A96B] focus:outline-none"
            />
          </div>

          <section className="overflow-hidden rounded-md border border-[#1E293B] bg-[#080F1D]">
            <div className="divide-y divide-[#1E293B]">
              {filteredCatalog.map(([key, item]) => (
                <div key={key} className="px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <p className="text-sm font-medium text-[#F4F3EF]">
                      {item.name}
                    </p>
                    <span className="font-[family-name:var(--font-mono)] text-xs text-[#C8A96B]">
                      {key}
                    </span>
                  </div>
                  <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#929CAB]">
                    {item.description}
                  </p>
                  <p className="mt-1.5 text-xs text-[#AAB7C8]">
                    Preferred formats: {item.preferred_formats.join(" · ")}
                  </p>
                </div>
              ))}
              {filteredCatalog.length === 0 && (
                <p className="px-5 py-8 text-center text-xs text-[#929CAB]">
                  No catalog entries match “{search}”.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
