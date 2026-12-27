/**
 * Report generation – Markdown and HTML with Cloud Dynasty styling tokens.
 * Ported directly from src/vendorproof/report.py.
 */

import type { ClaimScore, VendorClaim } from "./models";
import { CLAIM_CATEGORIES, getEvidenceCatalog } from "./frameworks";

const CLOUD_DYNASTY_CSS = `
:root {
  --cd-black: #030509;
  --cd-midnight: #080F1D;
  --cd-surface: #101827;
  --cd-ivory: #F4F3EF;
  --cd-muted: #929CAB;
  --cd-silver: #D9E0E8;
  --cd-platinum: #AAB7C8;
  --cd-gold: #C8A96B;
  --cd-blue: #315D91;
  --cd-violet: #6550A0;
  --cd-border: #252F3D;
  --cd-radius: 14px;
  --cd-shadow: 0 20px 60px #00000055;
}
body {
  background: var(--cd-black);
  color: var(--cd-ivory);
  font-family: 'Manrope', system-ui, sans-serif;
  line-height: 1.6;
  margin: 0;
  padding: 2rem;
}
h1, h2, h3 {
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-weight: 500;
  letter-spacing: 0.02em;
}
h1 { color: var(--cd-gold); font-size: 2.4rem; }
h2 { color: var(--cd-silver); border-bottom: 1px solid var(--cd-border); padding-bottom: 0.4rem; }
.card {
  background: var(--cd-midnight);
  border: 1px solid var(--cd-border);
  border-radius: var(--cd-radius);
  padding: 1.5rem;
  margin: 1rem 0;
  box-shadow: var(--cd-shadow);
}
.score-big {
  font-size: 3.5rem;
  color: var(--cd-gold);
  font-family: 'Instrument Serif', serif;
}
.band-APPROVE { color: #4ade80; }
.band-CONDITIONAL { color: #fbbf24; }
.band-REMEDIATE { color: #fb923c; }
.band-REJECT { color: #f87171; }
.meta { color: var(--cd-muted); font-size: 0.9rem; }
table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
th, td { text-align: left; padding: 0.6rem; border-bottom: 1px solid var(--cd-border); }
th { color: var(--cd-platinum); }
.disclaimer {
  font-size: 0.85rem;
  color: var(--cd-muted);
  border-top: 1px solid var(--cd-border);
  margin-top: 2rem;
  padding-top: 1rem;
}
.brand {
  color: var(--cd-platinum);
  letter-spacing: 0.15em;
  text-transform: uppercase;
  font-size: 0.75rem;
}
`;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatUtcDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function renderMarkdownReport(
  claim: VendorClaim,
  score: ClaimScore
): string {
  const cat = CLAIM_CATEGORIES[claim.claim_category];
  const lines: string[] = [
    "# VENDORPROOF AI — Claim-to-Proof Report",
    "",
    "**Cloud Dynasty** · Beyond Boundaries. Beyond Time.",
    "",
    "---",
    "",
    "## Executive Summary",
    "",
    "| Field | Value |",
    "|-------|-------|",
    `| Vendor | ${claim.vendor_name} |`,
    `| Product / Service | ${claim.product_or_service} |`,
    `| Claim Category | ${cat?.title ?? claim.claim_category} |`,
    `| Overall Score | **${score.overall_score} / 100** |`,
    `| Decision Band | **${score.decision_band}** |`,
    `| Evidence Coverage | ${Math.round(score.evidence_coverage * 100)}% of required types |`,
    `| Scored At (UTC) | ${formatUtcDateTime(score.scored_at)} |`,
    "",
    "### Claim Statement",
    "",
    `> ${claim.claim_statement}`,
    "",
    "### Claimed Mechanisms",
    "",
    claim.claimed_mechanisms.length > 0
      ? claim.claimed_mechanisms.join(", ")
      : "_None explicitly stated_",
    "",
    "## Dimension Scores",
    "",
    "| Dimension | Weight | Raw (0-1) | Weighted | Rationale |",
    "|-----------|--------|-----------|----------|-----------|",
  ];

  for (const d of score.dimension_scores) {
    lines.push(
      `| ${d.dimension} | ${d.weight.toFixed(2)} | ${d.raw_score.toFixed(2)} | ${d.weighted_score.toFixed(3)} | ${d.rationale} |`
    );
  }

  if (score.technical_feasibility_notes.length > 0) {
    lines.push("", "## Technical Feasibility Notes", "");
    for (const n of score.technical_feasibility_notes) {
      lines.push(`- ${n}`);
    }
  }

  lines.push("", "## Recommendations", "");
  for (const r of score.recommendations) {
    lines.push(`- ${r}`);
  }

  lines.push(
    "",
    "## Framework Alignment",
    "",
    `- Primary framework lens: \`${score.framework_alignment.primary ?? "None"}\``,
    `- EU AI Act Article 50 codes considered: [${score.framework_alignment.eu_ai_act_art50.map((c) => `'${c}'`).join(", ")}]`,
    `- Decision band: **${score.decision_band}**`,
    "",
    "## Evidence Inventory",
    ""
  );

  const catalog = getEvidenceCatalog();
  if (claim.evidence.length > 0) {
    for (const e of claim.evidence) {
      const name = catalog[e.evidence_type]?.name ?? e.evidence_type;
      const suffix = e.title ? ` — ${e.title}` : "";
      lines.push(
        `- **${name}** (\`${e.evidence_type}\`) — status: ${e.status}${suffix}`
      );
    }
  } else {
    lines.push("_No evidence artifacts attached._");
  }

  const today = new Date().toISOString().slice(0, 10);
  lines.push(
    "",
    "---",
    "",
    `*Generated by VENDORPROOF AI · Cloud Dynasty · ${today}*`,
    "",
    "> **Disclaimer**: This score is an evidence-based decision-support output. " +
      "It does not constitute legal advice, formal certification, or a conformity assessment " +
      "under the EU AI Act, ISO/IEC 42001 or any other regime. Independent professional review is required."
  );

  return lines.join("\n");
}

export function renderHtmlReport(
  claim: VendorClaim,
  score: ClaimScore
): string {
  const bandClass = `band-${escapeHtml(score.decision_band)}`;
  const rows = score.dimension_scores
    .map(
      (d) =>
        `<tr><td>${escapeHtml(d.dimension)}</td><td>${d.weight.toFixed(2)}</td><td>${d.raw_score.toFixed(2)}</td>` +
        `<td>${d.weighted_score.toFixed(3)}</td><td>${escapeHtml(d.rationale)}</td></tr>`
    )
    .join("");
  const notes = score.technical_feasibility_notes
    .map((n) => `<li>${escapeHtml(n)}</li>`)
    .join("");
  const recs = score.recommendations
    .map((r) => `<li>${escapeHtml(r)}</li>`)
    .join("");
  const evidence =
    claim.evidence
      .map(
        (e) =>
          `<li><strong>${escapeHtml(e.evidence_type)}</strong> — ${escapeHtml(e.status)} — ${escapeHtml(e.title ?? "")}</li>`
      )
      .join("") || "<li>No evidence attached</li>";
  const mechanismsText =
    claim.claimed_mechanisms.length > 0
      ? escapeHtml(claim.claimed_mechanisms.join(", "))
      : "—";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>VENDORPROOF AI · Claim-to-Proof Report</title>
  <style>${CLOUD_DYNASTY_CSS}</style>
</head>
<body>
  <div class="brand">CLOUD DYNASTY · VENDORPROOF AI</div>
  <h1>Claim-to-Proof Report</h1>
  <p class="meta">Beyond Boundaries. Beyond Time. · Built on Vision, United by Purpose, Defined by Infinity.</p>

  <div class="card">
    <div class="score-big">${escapeHtml(String(score.overall_score))}</div>
    <div class="${bandClass}" style="font-size:1.4rem;font-weight:600;">${escapeHtml(score.decision_band)}</div>
    <p class="meta">Evidence coverage: ${Math.round(score.evidence_coverage * 100)}% · Scored ${formatUtcDateTime(score.scored_at)} UTC</p>
  </div>

  <div class="card">
    <h2>Vendor &amp; Claim</h2>
    <p><strong>Vendor:</strong> ${escapeHtml(claim.vendor_name)}<br/>
       <strong>Product:</strong> ${escapeHtml(claim.product_or_service)}<br/>
       <strong>Category:</strong> ${escapeHtml(claim.claim_category)}</p>
    <p><em>“${escapeHtml(claim.claim_statement)}”</em></p>
    <p><strong>Claimed mechanisms:</strong> ${mechanismsText}</p>
  </div>

  <div class="card">
    <h2>Dimension Scores</h2>
    <table>
      <thead><tr><th>Dimension</th><th>Weight</th><th>Raw</th><th>Weighted</th><th>Rationale</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>

  <div class="card">
    <h2>Technical Feasibility Notes</h2>
    <ul>${notes || "<li>None</li>"}</ul>
  </div>

  <div class="card">
    <h2>Recommendations</h2>
    <ul>${recs}</ul>
  </div>

  <div class="card">
    <h2>Evidence Inventory</h2>
    <ul>${evidence}</ul>
  </div>

  <div class="disclaimer">
    This score is an evidence-based decision-support output. It does not constitute legal advice,
    formal certification, or a conformity assessment under the EU AI Act, ISO/IEC 42001 or any other regime.
    Independent professional review is required.<br/><br/>
    <strong>VENDORPROOF AI · Cloud Dynasty</strong> · ${new Date().getUTCFullYear()}
  </div>
</body>
</html>`;
}
