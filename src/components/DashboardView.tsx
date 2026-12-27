import { useMemo } from "react";
import {
  EvidenceStatus,
  computePortfolioRiskIntelligence,
  isEvidenceExpired,
  type AuditEvent,
  type RemediationTask,
  type SavedReview,
  type VendorClaim,
} from "../vendorproof";
import {
  bandTextColor,
  formatFrameworkLabel,
  formatShortDate,
} from "./ui";

interface DashboardViewProps {
  reviews: SavedReview[];
  remediationTasks: RemediationTask[];
  auditEvents: AuditEvent[];
  onOpenClaim: (claim: VendorClaim) => void;
  onNavigate: (
    view: "review" | "registry" | "requests" | "validator" | "frameworks" | "remediation" | "audit"
  ) => void;
  onExportMasterPdf: () => void;
  onExportMasterDocx: () => void;
}

export function DashboardView({
  reviews,
  remediationTasks,
  auditEvents,
  onOpenClaim,
  onNavigate,
  onExportMasterPdf,
  onExportMasterDocx,
}: DashboardViewProps) {
  const analytics = useMemo(() => {
    const vendors = new Set(reviews.map((r) => r.claim.vendor_name.trim().toLowerCase()));
    const products = new Set(
      reviews.map((r) => `${r.claim.vendor_name}::${r.claim.product_or_service}`.toLowerCase())
    );
    const totalClaims = reviews.length;

    let totalArtifacts = 0;
    let verifiedArtifacts = 0;
    let rejectedArtifacts = 0;
    let expiredArtifacts = 0;

    for (const r of reviews) {
      for (const e of r.claim.evidence) {
        totalArtifacts += 1;
        if (
          e.status === EvidenceStatus.VERIFIED ||
          e.status === EvidenceStatus.TECHNICALLY_VERIFIED
        ) {
          verifiedArtifacts += 1;
        }
        if (e.status === EvidenceStatus.REJECTED) rejectedArtifacts += 1;
        if (isEvidenceExpired(e)) expiredArtifacts += 1;
      }
    }

    const meanScore =
      totalClaims > 0
        ? reviews.reduce((sum, r) => sum + r.score.overall_score, 0) / totalClaims
        : 0;

    const bandCounts: Record<string, number> = {
      APPROVE: 0,
      CONDITIONAL: 0,
      REMEDIATE: 0,
      REJECT: 0,
    };
    const frameworkBuckets = new Map<string, { count: number; totalScore: number; totalCoverage: number }>();

    for (const r of reviews) {
      bandCounts[r.score.decision_band] = (bandCounts[r.score.decision_band] ?? 0) + 1;
      const fw = r.score.framework_alignment.primary ?? "GENERAL";
      const cur = frameworkBuckets.get(fw) ?? { count: 0, totalScore: 0, totalCoverage: 0 };
      cur.count += 1;
      cur.totalScore += r.score.overall_score;
      cur.totalCoverage += r.score.evidence_coverage;
      frameworkBuckets.set(fw, cur);
    }

    const frameworks = Array.from(frameworkBuckets.entries()).map(([fw, v]) => ({
      framework: fw,
      label: formatFrameworkLabel(fw),
      count: v.count,
      avgScore: v.totalScore / v.count,
      avgCoverage: (v.totalCoverage / v.count) * 100,
    }));

    const highRiskReviews = reviews.filter(
      (r) => r.score.decision_band === "REMEDIATE" || r.score.decision_band === "REJECT"
    );

    const openTasks = remediationTasks.filter((t) => t.status !== "resolved");
    const criticalTasks = openTasks.filter(
      (t) => t.severity === "critical" || t.severity === "high"
    );
    const upcomingDeadlines = [...openTasks]
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
      .slice(0, 5);

    const gateAlerts = reviews.flatMap((r) =>
      (r.score.gate_flags ?? []).map((g) => ({
        id: `${r.id}-${g.code}`,
        vendor: r.claim.vendor_name,
        claim: r.claim,
        severity: g.severity,
        reason: g.reason,
        cappedBand: g.capped_band,
      }))
    );

    return {
      vendorCount: vendors.size,
      productCount: products.size,
      totalClaims,
      totalArtifacts,
      verifiedArtifacts,
      rejectedArtifacts,
      expiredArtifacts,
      meanScore,
      bandCounts,
      frameworks,
      highRiskReviews,
      openTaskCount: openTasks.length,
      criticalTaskCount: criticalTasks.length,
      upcomingDeadlines,
      gateAlerts,
    };
  }, [reviews, remediationTasks]);

  const riskIntel = useMemo(
    () => computePortfolioRiskIntelligence(reviews),
    [reviews]
  );

  const recentEvents = useMemo(
    () => [...auditEvents].reverse().slice(0, 6),
    [auditEvents]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#929CAB]">
          Live metrics computed from saved vendor reviews, remediation tasks, and
          local audit events.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportMasterPdf}
            className="cursor-pointer whitespace-nowrap rounded-md border border-[#1E293B] bg-[#080F1D] px-3.5 py-1.5 text-xs font-medium text-[#D9E0E8] transition-colors hover:border-[#C8A96B] hover:text-[#F4F3EF]"
          >
            Export Master PDF
          </button>
          <button
            type="button"
            onClick={onExportMasterDocx}
            className="cursor-pointer whitespace-nowrap rounded-md border border-[#C8A96B]/70 bg-[#080F1D] px-3.5 py-1.5 text-xs font-medium text-[#C8A96B] transition-colors hover:bg-[#C8A96B] hover:text-[#030509]"
          >
            Export Master DOCX
          </button>
        </div>
      </div>

      {/* Live KPI Strip — zero hardcoded figures */}
      <section aria-label="Executive metrics">
        <div className="grid grid-cols-2 border border-[#1E293B] bg-[#080F1D] md:grid-cols-3 lg:grid-cols-6">
          <div className="border-b border-r border-[#1E293B] p-4 lg:border-b-0">
            <p className="text-xs text-[#929CAB]">Vendors</p>
            <p className="mt-1.5 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-[#F4F3EF]">
              {analytics.vendorCount}
            </p>
            <p className="mt-0.5 text-[11px] tabular-nums text-[#929CAB]">
              {analytics.productCount} products
            </p>
          </div>
          <div className="border-b border-[#1E293B] p-4 md:border-r lg:border-b-0">
            <p className="text-xs text-[#929CAB]">Claims Assessed</p>
            <p className="mt-1.5 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-[#F4F3EF]">
              {analytics.totalClaims}
            </p>
            <p className="mt-0.5 text-[11px] text-[#929CAB]">Active registry</p>
          </div>
          <div className="border-b border-r border-[#1E293B] p-4 md:border-r-0 lg:border-b-0 lg:border-r">
            <p className="text-xs text-[#929CAB]">Readiness Score</p>
            <p className="mt-1.5 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-[#C8A96B]">
              {analytics.meanScore.toFixed(1)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#929CAB]">Mean / 100</p>
          </div>
          <div className="border-b border-[#1E293B] p-4 md:border-b-0 md:border-r">
            <p className="text-xs text-[#929CAB]">Verified Artifacts</p>
            <p className="mt-1.5 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-emerald-300">
              {analytics.verifiedArtifacts}
            </p>
            <p className="mt-0.5 text-[11px] tabular-nums text-[#929CAB]">
              of {analytics.totalArtifacts} attached
            </p>
          </div>
          <div className="border-r border-[#1E293B] p-4">
            <p className="text-xs text-[#929CAB]">High-Risk Vendors</p>
            <p className="mt-1.5 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-orange-300">
              {analytics.highRiskReviews.length}
            </p>
            <p className="mt-0.5 text-[11px] text-[#929CAB]">Remediate / Reject</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#929CAB]">Open Gaps</p>
            <p className="mt-1.5 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-[#F4F3EF]">
              {analytics.openTaskCount}
            </p>
            <p className="mt-0.5 text-[11px] tabular-nums text-amber-300">
              {analytics.criticalTaskCount} critical/high
            </p>
          </div>
        </div>
      </section>

      {/* Middle Analytics Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Risk Distribution */}
        <section className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5 lg:col-span-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-2xl font-medium text-[#C8A96B]">
              Decision Band Distribution
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("registry")}
              className="cursor-pointer whitespace-nowrap text-xs text-[#AAB7C8] underline-offset-4 hover:text-[#C8A96B] hover:underline"
            >
              View registry
            </button>
          </div>

          <div className="mt-5 space-y-4">
            {(["APPROVE", "CONDITIONAL", "REMEDIATE", "REJECT"] as const).map(
              (band) => {
                const count = analytics.bandCounts[band] ?? 0;
                const pct =
                  analytics.totalClaims > 0
                    ? Math.round((count / analytics.totalClaims) * 100)
                    : 0;
                const barColor =
                  band === "APPROVE"
                    ? "bg-emerald-400"
                    : band === "CONDITIONAL"
                      ? "bg-amber-300"
                      : band === "REMEDIATE"
                        ? "bg-orange-400"
                        : "bg-red-400";
                return (
                  <div key={band}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className={`font-semibold ${bandTextColor(band)}`}>
                        {band}
                      </span>
                      <span className="font-[family-name:var(--font-mono)] tabular-nums text-[#D9E0E8]">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#101827]">
                      <div
                        className={`h-full transition-all duration-200 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              }
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1 border-t border-[#1E293B] pt-3 text-xs text-[#929CAB]">
            <span>Rejected artifacts: {analytics.rejectedArtifacts}</span>
            <span aria-hidden="true">·</span>
            <span>Expired artifacts: {analytics.expiredArtifacts}</span>
          </div>
        </section>

        {/* Framework Coverage */}
        <section className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5 lg:col-span-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-2xl font-medium text-[#C8A96B]">
              Framework Readiness Overview
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("frameworks")}
              className="cursor-pointer whitespace-nowrap text-xs text-[#AAB7C8] underline-offset-4 hover:text-[#C8A96B] hover:underline"
            >
              Open crosswalk
            </button>
          </div>

          {analytics.frameworks.length === 0 ? (
            <p className="mt-6 text-xs text-[#929CAB]">
              Save a vendor review to see framework-level readiness analytics.
            </p>
          ) : (
            <div className="mt-5 divide-y divide-[#1E293B]">
              {analytics.frameworks.map((fw) => (
                <div key={fw.framework} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-[#F4F3EF]">
                      {fw.label}
                    </span>
                    <span className="font-[family-name:var(--font-mono)] text-xs tabular-nums text-[#C8A96B]">
                      {fw.avgScore.toFixed(1)} avg · {fw.avgCoverage.toFixed(0)}% cov
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#101827]">
                    <div
                      className="h-full bg-[#C8A96B]"
                      style={{ width: `${Math.min(100, fw.avgScore)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs tabular-nums text-[#929CAB]">
                    {fw.count} {fw.count === 1 ? "assessment" : "assessments"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Operational Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Critical Alerts / Mandatory Gates */}
        <section className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5 lg:col-span-4">
          <h2 className="text-2xl font-medium text-[#C8A96B]">
            Mandatory Gate Alerts
          </h2>
          {analytics.gateAlerts.length === 0 ? (
            <p className="mt-4 text-xs text-[#929CAB]">
              No active mandatory gate caps across saved reviews.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#1E293B]">
              {analytics.gateAlerts.slice(0, 5).map((alert) => (
                <div key={alert.id} className="py-3">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenClaim(alert.claim)}
                      className="cursor-pointer font-medium text-[#F4F3EF] hover:text-[#C8A96B]"
                    >
                      {alert.vendor}
                    </button>
                    <span
                      className={
                        alert.severity === "critical"
                          ? "font-medium text-red-400"
                          : "font-medium text-amber-300"
                      }
                    >
                      Cap: {alert.cappedBand}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#929CAB]">
                    {alert.reason}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Upcoming Deadlines */}
        <section className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5 lg:col-span-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-2xl font-medium text-[#C8A96B]">
              Upcoming Deadlines
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("remediation")}
              className="cursor-pointer whitespace-nowrap text-xs text-[#AAB7C8] underline-offset-4 hover:text-[#C8A96B] hover:underline"
            >
              Manage gaps
            </button>
          </div>
          {analytics.upcomingDeadlines.length === 0 ? (
            <p className="mt-4 text-xs text-[#929CAB]">
              No open remediation deadlines.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#1E293B]">
              {analytics.upcomingDeadlines.map((task) => (
                <div key={task.id} className="py-3">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[#F4F3EF]">
                      {task.title}
                    </span>
                    <span className="shrink-0 font-[family-name:var(--font-mono)] tabular-nums text-[#C8A96B]">
                      {task.due_date}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#929CAB]">
                    {task.vendor_name} · {task.severity.toUpperCase()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Audit Activity */}
        <section className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5 lg:col-span-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-2xl font-medium text-[#C8A96B]">
              Recent Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("audit")}
              className="cursor-pointer whitespace-nowrap text-xs text-[#AAB7C8] underline-offset-4 hover:text-[#C8A96B] hover:underline"
            >
              Audit log
            </button>
          </div>
          {recentEvents.length === 0 ? (
            <p className="mt-4 text-xs text-[#929CAB]">
              Actions such as saving reviews, validating artifacts, and
              exporting reports will appear here with SHA-256 chain hashes.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#1E293B]">
              {recentEvents.map((ev) => (
                <div key={ev.id} className="py-3">
                  <p className="text-xs text-[#F4F3EF]">{ev.summary}</p>
                  <p className="mt-0.5 font-[family-name:var(--font-mono)] text-[11px] text-[#929CAB]">
                    {formatShortDate(ev.timestamp)} · {ev.target_label}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Risk Matrix & Evidence Freshness Intelligence */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5 lg:col-span-7">
          <h2 className="text-2xl font-medium text-[#C8A96B]">
            Residual Risk Matrix
          </h2>
          <p className="mt-0.5 text-xs text-[#929CAB]">
            Likelihood (evidence gaps, rejected/expired artifacts, active gates)
            × Impact (claim category &amp; absolute claim flags).
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="text-[#929CAB]">
                  <th className="w-24 p-2 text-left font-medium">
                    Likelihood
                  </th>
                  <th className="p-2 text-center font-medium">Low Impact</th>
                  <th className="p-2 text-center font-medium">Medium Impact</th>
                  <th className="p-2 text-center font-medium">High Impact</th>
                </tr>
              </thead>
              <tbody>
                {(["high", "medium", "low"] as const).map((likelihood) => (
                  <tr key={likelihood}>
                    <td className="p-2 font-medium capitalize text-[#AAB7C8]">
                      {likelihood}
                    </td>
                    {(["low", "medium", "high"] as const).map((impact) => {
                      const items = riskIntel.grid[likelihood][impact];
                      const tone =
                        likelihood === "high" && impact === "high"
                          ? "border-red-500/40 bg-red-950/35 text-red-200"
                          : (likelihood === "high" && impact === "medium") ||
                            (likelihood === "medium" && impact === "high")
                          ? "border-amber-500/35 bg-amber-950/25 text-amber-200"
                          : "border-[#1E293B] bg-[#030509] text-[#D9E0E8]";
                      return (
                        <td key={impact} className="p-1">
                          <div
                            className={`flex min-h-[3.25rem] flex-col items-center justify-center rounded border px-2 py-2 text-center ${tone}`}
                          >
                            <span className="font-[family-name:var(--font-mono)] text-base tabular-nums font-medium">
                              {items.length}
                            </span>
                            {items.length > 0 && (
                              <span className="mt-0.5 max-w-[140px] truncate text-[10px] opacity-85">
                                {items.map((i) => i.vendor_name).join(", ")}
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-md border border-[#1E293B] bg-[#080F1D] p-5 lg:col-span-5">
          <h2 className="text-2xl font-medium text-[#C8A96B]">
            Evidence Freshness
          </h2>
          <p className="mt-0.5 text-xs text-[#929CAB]">
            Live expiration status across {riskIntel.freshness.total} attached
            evidence artifact(s).
          </p>

          <dl className="mt-4 divide-y divide-[#1E293B] text-xs">
            {[
              ["Fresh (> 30 days remaining)", riskIntel.freshness.fresh, "text-emerald-300"],
              ["Expiring soon (≤ 30 days)", riskIntel.freshness.expiring_soon, "text-amber-300"],
              ["Expired", riskIntel.freshness.expired, "text-red-400"],
              ["Rejected", riskIntel.freshness.rejected, "text-red-400"],
              ["No expiry date recorded", riskIntel.freshness.no_expiry, "text-[#AAB7C8]"],
            ].map(([label, count, color]) => (
              <div
                key={label as string}
                className="flex items-center justify-between py-2.5"
              >
                <dt className="text-[#D9E0E8]">{label}</dt>
                <dd
                  className={`font-[family-name:var(--font-mono)] text-sm tabular-nums font-medium ${color}`}
                >
                  {count}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
