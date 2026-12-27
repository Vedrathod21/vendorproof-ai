import { useEffect, useMemo, useRef, useState } from "react";
import {
  CLAIM_CATEGORIES,
  type RemediationTask,
  type SavedReview,
  type VendorClaim,
} from "../vendorproof";
import { bandTextColor } from "./ui";
import type { WorkspaceView } from "./Sidebar";

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  reviews: SavedReview[];
  remediationTasks: RemediationTask[];
  onOpenClaim: (claim: VendorClaim) => void;
  onNavigate: (view: WorkspaceView) => void;
}

interface SearchHit {
  id: string;
  kind: "Vendor" | "Evidence" | "Claim" | "Remediation" | "Framework";
  title: string;
  subtitle: string;
  accent?: string;
  action: () => void;
}

const FRAMEWORK_INDEX: Array<{ id: string; title: string; subtitle: string }> = [
  {
    id: "fw-eu-50",
    title: "EU AI Act — Article 50 Transparency",
    subtitle: "Binding legal obligation · Marking, interaction disclosure & deepfake labelling",
  },
  {
    id: "fw-nist",
    title: "NIST AI RMF 1.0",
    subtitle: "Voluntary framework · GOVERN, MAP, MEASURE, MANAGE functions",
  },
  {
    id: "fw-iso",
    title: "ISO/IEC 42001:2023",
    subtitle: "Certifiable AI Management System (AIMS) · Annex A & SoA controls",
  },
];

export function GlobalSearchModal({
  open,
  onClose,
  reviews,
  remediationTasks,
  onOpenClaim,
  onNavigate,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchHit[] = [];

    for (const r of reviews) {
      const catTitle =
        CLAIM_CATEGORIES[r.claim.claim_category]?.title ??
        r.claim.claim_category;
      const vendorHay = `${r.claim.vendor_name} ${r.claim.product_or_service} ${catTitle} ${r.score.decision_band}`.toLowerCase();
      if (!q || vendorHay.includes(q)) {
        out.push({
          id: `v-${r.id}`,
          kind: "Vendor",
          title: `${r.claim.vendor_name} — ${r.claim.product_or_service}`,
          subtitle: `${catTitle} · ${r.score.overall_score.toFixed(1)} · ${r.score.decision_band}`,
          accent: bandTextColor(r.score.decision_band),
          action: () => {
            onOpenClaim(r.claim);
            onClose();
          },
        });
      }

      if (q && r.claim.claim_statement.toLowerCase().includes(q)) {
        out.push({
          id: `c-${r.id}`,
          kind: "Claim",
          title: r.claim.claim_statement.slice(0, 90),
          subtitle: `${r.claim.vendor_name} · Claim statement`,
          action: () => {
            onOpenClaim(r.claim);
            onClose();
          },
        });
      }

      if (q) {
        for (const ev of r.claim.evidence) {
          const evHay = `${ev.title} ${ev.evidence_type} ${ev.filename ?? ""} ${ev.content_hash ?? ""}`.toLowerCase();
          if (evHay.includes(q)) {
            out.push({
              id: `e-${r.id}-${ev.id}`,
              kind: "Evidence",
              title: ev.title,
              subtitle: `${r.claim.vendor_name} · ${ev.evidence_type} · ${ev.status}${ev.content_hash ? ` · ${ev.content_hash.slice(0, 12)}…` : ""}`,
              action: () => {
                onOpenClaim(r.claim);
                onClose();
              },
            });
          }
        }
      }
    }

    for (const t of remediationTasks) {
      const hay = `${t.title} ${t.vendor_name} ${t.owner} ${t.severity} ${t.status}`.toLowerCase();
      if (q && hay.includes(q)) {
        out.push({
          id: `t-${t.id}`,
          kind: "Remediation",
          title: t.title,
          subtitle: `${t.vendor_name} · ${t.severity.toUpperCase()} · ${t.status}`,
          action: () => {
            onNavigate("remediation");
            onClose();
          },
        });
      }
    }

    for (const fw of FRAMEWORK_INDEX) {
      if (
        !q ||
        fw.title.toLowerCase().includes(q) ||
        fw.subtitle.toLowerCase().includes(q)
      ) {
        out.push({
          id: fw.id,
          kind: "Framework",
          title: fw.title,
          subtitle: fw.subtitle,
          action: () => {
            onNavigate("frameworks");
            onClose();
          },
        });
      }
    }

    return out.slice(0, 24);
  }, [query, reviews, remediationTasks, onOpenClaim, onNavigate, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-md border border-[#1E293B] bg-[#080F1D] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center border-b border-[#1E293B] px-4 py-3">
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search vendors, claims, evidence filenames, SHA-256 hashes, remediation, or frameworks..."
            className="w-full bg-transparent text-sm text-[#F4F3EF] placeholder:text-[#929CAB] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="ml-3 shrink-0 cursor-pointer rounded border border-[#1E293B] px-2 py-0.5 font-[family-name:var(--font-mono)] text-[11px] text-[#929CAB] hover:text-[#F4F3EF]"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[26rem] overflow-y-auto divide-y divide-[#1E293B]">
          {hits.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-[#929CAB]">
              No matching records found for “{query}”.
            </p>
          ) : (
            hits.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={hit.action}
                className="flex w-full cursor-pointer items-start justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-[#101827]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#F4F3EF]">
                    {hit.title}
                  </p>
                  <p
                    className={`mt-0.5 truncate text-xs ${
                      hit.accent ?? "text-[#929CAB]"
                    }`}
                  >
                    {hit.subtitle}
                  </p>
                </div>
                <span className="shrink-0 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-wider text-[#C8A96B]">
                  {hit.kind}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
