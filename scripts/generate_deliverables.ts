/**
 * Generates real binary Master Portfolio PDF & DOCX deliverables on disk
 * using the live VendorProof AI scoring engine and sample dossiers.
 * Run via: npm run generate:reports
 */

import fs from "node:fs";
import path from "node:path";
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
import {
  CLAIM_CATEGORIES,
  buildInitialRegistry,
  deriveGapsForReview,
} from "../src/vendorproof";

const OUT_DIR = path.resolve(process.cwd(), "docs", "deliverables");
fs.mkdirSync(OUT_DIR, { recursive: true });

const reviews = buildInitialRegistry();
const tasks = reviews.flatMap((r) => deriveGapsForReview(r));
const generated = new Date().toISOString();

const totalVendors = new Set(
  reviews.map((r) => r.claim.vendor_name.trim().toLowerCase())
).size;
const meanScore =
  reviews.length > 0
    ? reviews.reduce((s, r) => s + r.score.overall_score, 0) / reviews.length
    : 0;
const highRisk = reviews.filter(
  (r) =>
    r.score.decision_band === "REJECT" ||
    r.score.decision_band === "REMEDIATE"
).length;
const gateCount = reviews.reduce(
  (s, r) => s + (r.score.gate_flags?.length ?? 0),
  0
);

const VERIFICATION_MATRIX: Array<[string, string, string]> = [
  ["SHA-256 content hashing", "REAL", "Web Crypto API (crypto.subtle.digest)"],
  ["Hash-chained audit trail", "REAL", "Local SHA-256 prev-hash chain verification"],
  ["Duplicate evidence detection", "REAL", "Exact SHA-256 matching across saved reviews"],
  ["Claim linguistic risk checks", "REAL (Rule-based)", "Deterministic pattern engine with traceability"],
  ["Binary & C2PA/JUMBF container scan", "REAL (Structural)", "Magic-byte, PNG caBX, JPEG APP11 & JUMBF offsets"],
  ["PDF Info-dictionary & XMP metadata", "REAL (Structural)", "Parses Title/Author/Creator/Producer & XMP marker"],
  ["Workspace backup & restore", "REAL", "Portable JSON snapshot verified via SHA-256 checksum"],
  ["PDF & DOCX native reporting", "REAL", "Binary jsPDF + jspdf-autotable and docx rendering"],
  ["AI Compliance Copilot", "REAL (Server-side)", "Express proxy calling Gemini (requires GEMINI_API_KEY)"],
  ["X.509 / COSE C2PA signature trust", "NOT AVAILABLE", "Pending PKI trust lists & C2PA SDK (see futureroadmap.md)"],
  ["Live watermark detector API", "NOT AVAILABLE", "Pending external detector integrations (see futureroadmap.md)"],
  ["Multi-tenant DB / Cloud SSO / RBAC", "PENDING", "Local workspace profile only (see futureroadmap.md)"],
];

// --- 1. Generate PDF ---
const pdf = new jsPDF({ unit: "pt", format: "a4" });
const pageWidth = pdf.internal.pageSize.getWidth();
const marginX = 40;

pdf.setFillColor(8, 15, 29);
pdf.rect(0, 0, pageWidth, 100, "F");
pdf.setTextColor(200, 169, 107);
pdf.setFont("helvetica", "bold");
pdf.setFontSize(19);
pdf.text("VENDORPROOF AI — MASTER PORTFOLIO REPORT", marginX, 42);
pdf.setFont("helvetica", "normal");
pdf.setFontSize(9.5);
pdf.setTextColor(170, 183, 200);
pdf.text(
  "Cloud Dynasty  |  Generated from sample dossiers & live scoring engine",
  marginX,
  60
);
pdf.text(
  `Generated: ${generated.slice(0, 19).replace("T", " ")} UTC  |  Note: Sample portfolio baseline`,
  marginX,
  78
);

pdf.setTextColor(24, 24, 27);
pdf.setFont("helvetica", "bold");
pdf.setFontSize(12);
pdf.text("1. Portfolio Baseline Summary", marginX, 126);

autoTable(pdf, {
  startY: 136,
  margin: { left: marginX, right: marginX },
  theme: "grid",
  headStyles: { fillColor: [8, 15, 29], textColor: [200, 169, 107] },
  styles: { fontSize: 9 },
  head: [["Metric", "Value", "Basis"]],
  body: [
    ["Unique Sample Vendors", String(totalVendors), "Live scoring over sample dossiers"],
    ["Assessed Claims", String(reviews.length), "EU AI Act Art. 50 / NIST / ISO 42001"],
    ["Mean Compliance Score", `${meanScore.toFixed(1)} / 100`, "Weighted claim-to-proof rubric"],
    ["High-Risk Reviews", String(highRisk), "Remediate / Reject bands"],
    ["Active Mandatory Gates", String(gateCount), "Prevent aggregate override"],
    ["Derived Remediation Tasks", String(tasks.length), "Generated via gap analysis engine"],
  ],
});

const afterSummary =
  (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
    ?.finalY ?? 260;

pdf.setFont("helvetica", "bold");
pdf.setFontSize(12);
pdf.text("2. Sample Vendor Dossiers", marginX, afterSummary + 26);

autoTable(pdf, {
  startY: afterSummary + 36,
  margin: { left: marginX, right: marginX },
  theme: "striped",
  headStyles: { fillColor: [8, 15, 29], textColor: [244, 243, 239] },
  styles: { fontSize: 8.5 },
  head: [["Vendor", "Product", "Category", "Coverage", "Score", "Band", "Gates"]],
  body: reviews.map((r) => [
    r.claim.vendor_name,
    r.claim.product_or_service,
    CLAIM_CATEGORIES[r.claim.claim_category]?.title ?? r.claim.claim_category,
    `${Math.round(r.score.evidence_coverage * 100)}%`,
    r.score.overall_score.toFixed(1),
    r.score.decision_band,
    String(r.score.gate_flags?.length ?? 0),
  ]),
});

const afterVendors =
  (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
    ?.finalY ?? 400;

pdf.setFont("helvetica", "bold");
pdf.setFontSize(12);
pdf.text("3. Verification Transparency Matrix", marginX, afterVendors + 26);

autoTable(pdf, {
  startY: afterVendors + 36,
  margin: { left: marginX, right: marginX },
  theme: "grid",
  headStyles: { fillColor: [8, 15, 29], textColor: [200, 169, 107] },
  styles: { fontSize: 8 },
  head: [["Capability", "Status", "Implementation Details"]],
  body: VERIFICATION_MATRIX,
});

const pdfPath = path.join(OUT_DIR, "vendorproof_master_portfolio.pdf");
fs.writeFileSync(pdfPath, Buffer.from(pdf.output("arraybuffer")));

// --- 2. Generate DOCX ---
const makeRow = (cells: string[], header = false) =>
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

const docxDoc = new Document({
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
              text: `Cloud Dynasty  |  Generated: ${generated.slice(0, 19).replace("T", " ")} UTC  |  Sample portfolio baseline`,
              italics: true,
              size: 18,
              color: "475569",
            }),
          ],
        }),
        new Paragraph({ text: "" }),
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          text: "1. Portfolio Baseline Summary",
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            makeRow(["Metric", "Value", "Basis"], true),
            makeRow(["Unique Sample Vendors", String(totalVendors), "Live scoring engine"]),
            makeRow(["Assessed Claims", String(reviews.length), "EU AI Act Art. 50 / NIST / ISO 42001"]),
            makeRow(["Mean Compliance Score", `${meanScore.toFixed(1)} / 100`, "Weighted claim-to-proof rubric"]),
            makeRow(["High-Risk Reviews", String(highRisk), "Remediate / Reject bands"]),
            makeRow(["Active Mandatory Gates", String(gateCount), "Prevent aggregate override"]),
            makeRow(["Derived Remediation Tasks", String(tasks.length), "Automated gap analysis"]),
          ],
        }),
        new Paragraph({ text: "" }),
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          text: "2. Sample Vendor Dossiers",
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            makeRow(["Vendor", "Product", "Coverage", "Score", "Band", "Gates"], true),
            ...reviews.map((r) =>
              makeRow([
                r.claim.vendor_name,
                r.claim.product_or_service,
                `${Math.round(r.score.evidence_coverage * 100)}%`,
                r.score.overall_score.toFixed(1),
                r.score.decision_band,
                String(r.score.gate_flags?.length ?? 0),
              ])
            ),
          ],
        }),
        new Paragraph({ text: "" }),
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          text: "3. Verification Transparency Matrix",
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            makeRow(["Capability", "Status", "Implementation Details"], true),
            ...VERIFICATION_MATRIX.map((row) => makeRow(row)),
          ],
        }),
        new Paragraph({ text: "" }),
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          text: "4. Pending Future Roadmap",
        }),
        new Paragraph({
          text: "See /futureroadmap.md for full specifications covering hosted multi-tenant persistence, cloud SSO/RBAC, cryptographic X.509/COSE C2PA SDK verification, live watermark detector APIs, and scheduled notifications.",
        }),
        new Paragraph({ text: "" }),
        new Paragraph({
          children: [
            new TextRun({
              text: "Disclaimer: Decision-support outputs only. Not legal advice, certification, or a notified-body conformity assessment.",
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

const docxPath = path.join(OUT_DIR, "vendorproof_master_portfolio.docx");
Packer.toBuffer(docxDoc).then((buf) => {
  fs.writeFileSync(docxPath, buf);
  console.log(`Generated:\n- ${pdfPath}\n- ${docxPath}`);
});
