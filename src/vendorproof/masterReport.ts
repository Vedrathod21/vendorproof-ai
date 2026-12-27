/**
 * Consolidated Master Portfolio & Architecture Report Exporters (PDF + DOCX).
 * Combines live workspace data (no fabricated metrics): vendor register,
 * mandatory decision gates, remediation backlog, verification transparency matrix,
 * audit trail integrity status, and prioritized next roadmap.
 */

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { CLAIM_CATEGORIES } from "./frameworks";
import type { AuditEvent } from "./audit";
import type { RemediationTask } from "./remediation";
import type { SavedReview } from "./samples";
import type { LocalWorkspaceProfile } from "./workspace";

export interface MasterReportInput {
  profile: LocalWorkspaceProfile;
  reviews: SavedReview[];
  remediationTasks: RemediationTask[];
  auditEvents: AuditEvent[];
  auditValid: boolean | null;
}

const VERIFICATION_MATRIX: Array<[string, string, string]> = [
  ["SHA-256 content hashing", "REAL", "Web Crypto API (crypto.subtle.digest)"],
  ["Hash-chained audit trail", "REAL", "Local SHA-256 prev-hash chain verification"],
  ["Duplicate evidence detection", "REAL", "Exact SHA-256 matching across saved reviews"],
  ["Claim linguistic risk checks", "REAL (Rule-based)", "Deterministic regex/pattern analysis with traceability"],
  ["Binary & C2PA/JUMBF container scan", "REAL (Structural)", "Magic-byte, PNG caBX, JPEG APP11 & JUMBF offsets"],
  ["X.509 / COSE C2PA signature trust", "NOT AVAILABLE", "Requires PKI trust lists & server-side C2PA SDK"],
  ["Live watermark detector API", "NOT AVAILABLE", "No external SynthID/vendor detector configured"],
  ["PDF & DOCX binary reporting", "REAL", "Native jsPDF + jspdf-autotable and docx exporters"],
  ["AI Compliance Copilot", "REAL (Server-side)", "Express proxy calling Gemini; requires GEMINI_API_KEY"],
  ["Multi-tenant DB / Auth / RBAC", "LOCAL ONLY", "Browser localStorage profile; cloud auth not enabled"],
];

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function summarize(input: MasterReportInput) {
  const totalVendors = new Set(
    input.reviews.map((r) => r.claim.vendor_name.trim().toLowerCase())
  ).size;
  const meanScore =
    input.reviews.length > 0
      ? input.reviews.reduce((s, r) => s + r.score.overall_score, 0) /
        input.reviews.length
      : 0;
  const openTasks = input.remediationTasks.filter(
    (t) => t.status !== "resolved"
  ).length;
  const highRisk = input.reviews.filter(
    (r) =>
      r.score.decision_band === "REJECT" ||
      r.score.decision_band === "REMEDIATE"
  ).length;
  const gateCount = input.reviews.reduce(
    (s, r) => s + (r.score.gate_flags?.length ?? 0),
    0
  );
  return { totalVendors, meanScore, openTasks, highRisk, gateCount };
}

export function exportMasterPortfolioPdf(input: MasterReportInput): string {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 40;
  const stats = summarize(input);
  const generated = new Date().toISOString();

  // Header banner
  doc.setFillColor(8, 15, 29);
  doc.rect(0, 0, pageWidth, 102, "F");
  doc.setTextColor(200, 169, 107);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("VENDORPROOF AI — MASTER PORTFOLIO REPORT", marginX, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(170, 183, 200);
  doc.text(
    "Cloud Dynasty  |  AI Compliance Intelligence & Verification Audit",
    marginX,
    60
  );
  doc.text(
    `Workspace: ${input.profile.organization}  |  Prepared by: ${input.profile.reviewerName} (${input.profile.role})  |  ${generated.slice(0, 19).replace("T", " ")} UTC`,
    marginX,
    78
  );

  // Part A — Executive Summary
  doc.setTextColor(24, 24, 27);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("1. Executive Portfolio Summary", marginX, 128);

  autoTable(doc, {
    startY: 138,
    margin: { left: marginX, right: marginX },
    theme: "grid",
    headStyles: { fillColor: [8, 15, 29], textColor: [200, 169, 107] },
    styles: { fontSize: 9 },
    head: [["Metric", "Live Value", "Notes"]],
    body: [
      ["Unique Vendors Registered", String(stats.totalVendors), "Derived from saved reviews"],
      ["Saved Claim Reviews", String(input.reviews.length), "Persisted in local workspace"],
      ["Mean Compliance Score", `${stats.meanScore.toFixed(1)} / 100`, "Weighted claim-to-proof rubric"],
      ["High-Risk Reviews (Remediate / Reject)", String(stats.highRisk), "Includes gate-capped bands"],
      ["Active Mandatory Gate Flags", String(stats.gateCount), "Prevent aggregate override"],
      ["Open Remediation Tasks", String(stats.openTasks), `${input.remediationTasks.length} total tracked`],
      [
        "Audit Events & Integrity",
        `${input.auditEvents.length} events`,
        input.auditValid === null
          ? "Not verified yet"
          : input.auditValid
          ? "SHA-256 chain valid"
          : "Chain integrity broken",
      ],
    ],
  });

  // Part B — Vendor Register
  const afterExec =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 280;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("2. Vendor Review Portfolio", marginX, afterExec + 26);

  autoTable(doc, {
    startY: afterExec + 36,
    margin: { left: marginX, right: marginX },
    theme: "striped",
    headStyles: { fillColor: [8, 15, 29], textColor: [244, 243, 239] },
    styles: { fontSize: 8 },
    head: [["Vendor", "Product", "Category", "Coverage", "Score", "Band", "Gates"]],
    body:
      input.reviews.length > 0
        ? input.reviews.map((r) => [
            r.claim.vendor_name,
            r.claim.product_or_service,
            CLAIM_CATEGORIES[r.claim.claim_category]?.title ??
              r.claim.claim_category,
            `${Math.round(r.score.evidence_coverage * 100)}%`,
            r.score.overall_score.toFixed(1),
            r.score.decision_band,
            String(r.score.gate_flags?.length ?? 0),
          ])
        : [["No saved vendor reviews", "-", "-", "-", "-", "-", "-"]],
  });

  // Part C — Real vs. Simulated vs. Not Available Matrix
  const afterVendors =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 420;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("3. Verification Transparency Matrix", marginX, afterVendors + 26);

  autoTable(doc, {
    startY: afterVendors + 36,
    margin: { left: marginX, right: marginX },
    theme: "grid",
    headStyles: { fillColor: [8, 15, 29], textColor: [200, 169, 107] },
    styles: { fontSize: 8 },
    head: [["Capability", "Verification Status", "Implementation Notes"]],
    body: VERIFICATION_MATRIX,
  });

  // Part D — Open Remediation Summary
  const afterMatrix =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 600;
  if (afterMatrix > 660) {
    doc.addPage();
  }
  const remY = afterMatrix > 660 ? 50 : afterMatrix + 26;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("4. Open Remediation Backlog", marginX, remY);

  const openList = input.remediationTasks
    .filter((t) => t.status !== "resolved")
    .slice(0, 20);

  autoTable(doc, {
    startY: remY + 10,
    margin: { left: marginX, right: marginX },
    theme: "striped",
    headStyles: { fillColor: [8, 15, 29], textColor: [244, 243, 239] },
    styles: { fontSize: 7.5 },
    head: [["Vendor", "Gap Title", "Severity", "Status", "Owner", "Due"]],
    body:
      openList.length > 0
        ? openList.map((t) => [
            t.vendor_name,
            t.title,
            t.severity.toUpperCase(),
            t.status,
            t.owner || "Unassigned",
            t.due_date || "-",
          ])
        : [["-", "No open remediation tasks", "-", "-", "-", "-"]],
  });

  // Disclaimer footer
  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 720;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Disclaimer: Decision-support outputs only. Not legal advice, certification, or a notified-body conformity assessment. Cloud authentication is not enabled in this local workspace.",
    marginX,
    Math.min(lastY + 24, doc.internal.pageSize.getHeight() - 28),
    { maxWidth: pageWidth - marginX * 2 }
  );

  const filename = `vendorproof_master_portfolio_${generated.slice(0, 10)}.pdf`;
  triggerDownload(doc.output("blob"), filename);
  return filename;
}

export async function exportMasterPortfolioDocx(
  input: MasterReportInput
): Promise<string> {
  const stats = summarize(input);
  const generated = new Date().toISOString();

  const makeTableRow = (cells: string[], header = false) =>
    new TableRow({
      tableHeader: header,
      children: cells.map(
        (text) =>
          new TableCell({
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text,
                    bold: header,
                    size: header ? 18 : 16,
                    color: header ? "C8A96B" : "1E293B",
                  }),
                ],
              }),
            ],
            shading: header ? { fill: "080F1D" } : undefined,
          })
      ),
    });

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.LEFT,
            heading: HeadingLevel.TITLE,
            children: [
              new TextRun({
                text: "VENDORPROOF AI — Master Portfolio Report",
                bold: true,
                color: "080F1D",
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `Cloud Dynasty  |  Organization: ${input.profile.organization}  |  Reviewer: ${input.profile.reviewerName} (${input.profile.role})  |  Generated: ${generated.slice(0, 19).replace("T", " ")} UTC`,
                italics: true,
                size: 18,
                color: "475569",
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            text: "1. Executive Portfolio Summary",
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              makeTableRow(["Metric", "Live Value"], true),
              makeTableRow(["Unique Vendors Registered", String(stats.totalVendors)]),
              makeTableRow(["Saved Claim Reviews", String(input.reviews.length)]),
              makeTableRow(["Mean Compliance Score", `${stats.meanScore.toFixed(1)} / 100`]),
              makeTableRow(["High-Risk Reviews", String(stats.highRisk)]),
              makeTableRow(["Active Mandatory Gate Flags", String(stats.gateCount)]),
              makeTableRow(["Open Remediation Tasks", String(stats.openTasks)]),
              makeTableRow([
                "Audit Events",
                `${input.auditEvents.length} (${input.auditValid === null ? "unverified" : input.auditValid ? "chain valid" : "chain broken"})`,
              ]),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            text: "2. Vendor Review Portfolio",
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              makeTableRow(
                ["Vendor", "Product", "Coverage", "Score", "Band", "Gates"],
                true
              ),
              ...(input.reviews.length > 0
                ? input.reviews.map((r) =>
                    makeTableRow([
                      r.claim.vendor_name,
                      r.claim.product_or_service,
                      `${Math.round(r.score.evidence_coverage * 100)}%`,
                      r.score.overall_score.toFixed(1),
                      r.score.decision_band,
                      String(r.score.gate_flags?.length ?? 0),
                    ])
                  )
                : [makeTableRow(["No saved reviews", "-", "-", "-", "-", "-"])]),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            text: "3. Verification Transparency Matrix (REAL vs. SIMULATED vs. NOT AVAILABLE)",
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              makeTableRow(["Capability", "Status", "Notes"], true),
              ...VERIFICATION_MATRIX.map((row) => makeTableRow(row)),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            text: "4. Remaining Infrastructure Roadmap",
          }),
          new Paragraph({
            text: "• Hosted multi-tenant database and encrypted binary evidence object storage.",
          }),
          new Paragraph({
            text: "• Cryptographic X.509/COSE C2PA SDK verification and live watermark detector integrations.",
          }),
          new Paragraph({
            text: "• Server-enforced authentication, SSO, RBAC, and tamper-evident remote audit storage.",
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            children: [
              new TextRun({
                text: "Disclaimer: Decision-support outputs only. Not legal advice, certification, or a notified-body conformity assessment. Workspace profile is local-only.",
                italics: true,
                size: 16,
                color: "64748B",
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const filename = `vendorproof_master_portfolio_${generated.slice(0, 10)}.docx`;
  triggerDownload(blob, filename);
  return filename;
}
