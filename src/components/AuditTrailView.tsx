import { useMemo, useState } from "react";
import {
  verifyAuditChain,
  type AuditEvent,
  type AuditEventType,
} from "../vendorproof";
import { downloadTextFile } from "./ui";

interface AuditTrailViewProps {
  events: AuditEvent[];
}

export function AuditTrailView({ events }: AuditTrailViewProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | AuditEventType>("all");
  const [verification, setVerification] = useState<{
    valid: boolean;
    checked_count: number;
    broken_at_index: number | null;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...events]
      .reverse()
      .filter((ev) => {
        if (typeFilter !== "all" && ev.event_type !== typeFilter) return false;
        if (!q) return true;
        return (
          ev.summary.toLowerCase().includes(q) ||
          ev.target_label.toLowerCase().includes(q) ||
          ev.actor.toLowerCase().includes(q) ||
          ev.hash.toLowerCase().includes(q)
        );
      });
  }, [events, search, typeFilter]);

  const handleVerify = async () => {
    const res = await verifyAuditChain(events);
    setVerification(res);
  };

  const handleExportJson = () => {
    downloadTextFile(
      JSON.stringify(events, null, 2),
      "vendorproof_audit_trail.json",
      "application/json"
    );
  };

  const handleExportCsv = () => {
    const header = "timestamp,actor,event_type,target_label,summary,hash,prev_hash";
    const escapeCsv = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const rows = events.map((ev) =>
      [
        ev.timestamp,
        ev.actor,
        ev.event_type,
        ev.target_label,
        ev.summary,
        ev.hash,
        ev.prev_hash,
      ]
        .map(escapeCsv)
        .join(",")
    );
    downloadTextFile(
      [header, ...rows].join("\n"),
      "vendorproof_audit_trail.csv",
      "text/csv"
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#1E293B] pb-5 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search summaries, labels, hashes..."
            aria-label="Search audit events"
            className="w-full rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-sm text-[#F4F3EF] placeholder:text-[#929CAB]/70 sm:w-64 focus:border-[#C8A96B] focus:outline-none"
          />

          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as "all" | AuditEventType)
            }
            aria-label="Filter by event type"
            className="rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
          >
            <option value="all">All event types</option>
            <option value="review_saved">Review saved</option>
            <option value="review_deleted">Review deleted</option>
            <option value="evidence_uploaded">Evidence uploaded</option>
            <option value="evidence_validated">Evidence validated</option>
            <option value="report_exported">Report exported</option>
            <option value="remediation_updated">Remediation updated</option>
            <option value="remediation_synced">Remediation synced</option>
            <option value="registry_reset">Registry reset</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleVerify}
            className="cursor-pointer whitespace-nowrap rounded-md bg-[#C8A96B] px-4 py-2 text-xs font-semibold text-[#030509] transition-colors hover:bg-[#d8bc82]"
          >
            Verify Hash Chain
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="cursor-pointer whitespace-nowrap rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-xs text-[#D9E0E8] hover:border-[#C8A96B]"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="cursor-pointer whitespace-nowrap rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-xs text-[#D9E0E8] hover:border-[#C8A96B]"
          >
            Export JSON
          </button>
        </div>
      </div>

      {/* Integrity verification banner */}
      {verification && (
        <div
          className={`rounded-md border px-4 py-3 text-xs ${
            verification.valid
              ? "border-emerald-500/35 bg-emerald-950/25 text-emerald-200"
              : "border-red-500/35 bg-red-950/25 text-red-200"
          }`}
        >
          {verification.valid ? (
            <span>
              REAL Web Crypto SHA-256 chain check passed across{" "}
              <strong className="font-[family-name:var(--font-mono)] tabular-nums">
                {verification.checked_count}
              </strong>{" "}
              append-only audit events. No tampering detected in local chain.
            </span>
          ) : (
            <span>
              Chain integrity break detected at event index{" "}
              <strong className="font-[family-name:var(--font-mono)]">
                {verification.broken_at_index}
              </strong>
              . Local storage may have been modified outside the application.
            </span>
          )}
        </div>
      )}

      {/* Event list */}
      <section className="overflow-hidden rounded-md border border-[#1E293B] bg-[#080F1D]">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-[#D9E0E8]">
              {events.length === 0
                ? "No audit events recorded yet."
                : "No audit events match your filter."}
            </p>
            <p className="mt-1 text-xs text-[#929CAB]">
              Actions taken in Claim Review, Remediation, and Vendor Registry
              are appended automatically with SHA-256 chain links.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#1E293B] text-[#929CAB]">
                  <th className="px-5 py-3">Timestamp (UTC)</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-5 py-3 text-right">Chain Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                {filtered.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#0D1526]">
                    <td className="whitespace-nowrap px-5 py-3 font-[family-name:var(--font-mono)] tabular-nums text-[#929CAB]">
                      {ev.timestamp.replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-[family-name:var(--font-mono)] text-[#C8A96B]">
                      {ev.event_type}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-[#F4F3EF]">
                      {ev.target_label}
                    </td>
                    <td className="px-4 py-3 text-[#D9E0E8]">{ev.summary}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-[family-name:var(--font-mono)] text-[#AAB7C8]">
                      {ev.hash.slice(0, 12)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
