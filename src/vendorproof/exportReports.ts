/**
 * Native Binary Report Exporters — PDF (jsPDF) and DOCX (docx library).
 * Styled with Cloud Dynasty tokens and includes complete traceability:
 * executive summary, mandatory gates, claim intelligence flags, dimension scores,
 * evidence inventory, recommendations, and limitations/disclaimers.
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
import { analyzeClaimStatement } from "./claimIntelligence";
import { CLAIM_CATEGORIES } from "./frameworks";
import type { ClaimScore, VendorClaim } from "./models";

function slugifyVendor(name: string): string {
  return (name || "vendor").toLowerCase().replace(/[^a-z0-9]+/g, "_");
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportPdfReport(claim: VendorClaim, score: ClaimScore): string {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const cat = CLAIM_CATEGORIES[claim.claim_category];
  const intel = analyzeClaimStatement(
    claim.claim_statement,
    claim.claimed_mechanisms
  );
  const marginX = 44;
  const pageWidth = doc.internal.pageSize.getWidth();

  // Dark Midnight header banner
  doc.setFillColor(8, 15, 29);
  doc.rect(0, 0, pageWidth, 96, "F");
  doc.setTextColor(200, 169, 107); // Dynasty Gold
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("VENDORPROOF AI", marginX, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(170, 183, 200);
  doc.text(
    "Cloud Dynasty  |  Claim-to-Proof Compliance Assessment Report",
    marginX,
    60
  );
  doc.text(
    `Scored: ${score.scored_at.replace("T", " ").slice(0, 19)} UTC`,
    marginX,
    76
  );

  // Executive Score Block
  doc.setTextColor(24, 24, 27);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Executive Summary", marginX, 126);

  autoTable(doc, {
    startY: 136,
    margin: { left: marginX, right: marginX },
    theme: "grid",
    headStyles: { fillColor: [8, 15, 29], textColor: [200, 169, 107] },
    styles: { fontSize: 9, cellPadding: 6 },
    head: [["Field", "Value"]],
    body: [
      ["Vendor", claim.vendor_name],
      ["Product / Service", claim.product_or_service],
      ["Claim Category", cat?.title ?? claim.claim_category],
      ["Overall Score", `${score.overall_score.toFixed(1)} / 100`],
      [
        "Decision Band",
        score.uncapped_band !== score.decision_band
          ? `${score.decision_band} (capped from ${score.uncapped_band})`
          : score.decision_band,
      ],
      [
        "Evidence Coverage",
        `${Math.round(score.evidence_coverage * 100)}% of required non-expired artifacts`,
      ],
      [
        "Claimed Mechanisms",
        claim.claimed_mechanisms.join(", ") || "None explicitly stated",
      ],
    ],
  });

  let y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
    ?.finalY ?? 260;
  y += 22;

  // Claim Statement
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Claim Statement", marginX, y);
  y += 14;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  const stmtLines = doc.splitTextToSize(
    `"${claim.claim_statement || "(none supplied)"}"`,
    pageWidth - marginX * 2
  );
  doc.text(stmtLines, marginX, y);
  y += stmtLines.length * 12 + 12;

  // Mandatory gates (if any)
  if (score.gate_flags.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(185, 28, 28);
    doc.text("Mandatory Compliance Gates Triggered", marginX, y);
    y += 10;
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      headStyles: { fillColor: [127, 29, 29], textColor: [255, 255, 255] },
      styles: { fontSize: 8.5, cellPadding: 5 },
      head: [["Gate Code", "Severity", "Band Cap", "Reason"]],
      body: score.gate_flags.map((g) => [
        g.code,
        g.severity.toUpperCase(),
        g.capped_band,
        g.reason,
      ]),
    });
    y =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? y + 60;
    y += 20;
    doc.setTextColor(24, 24, 27);
  }

  // Dimension Breakdown
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Scoring Dimension Breakdown", marginX, y);
  autoTable(doc, {
    startY: y + 8,
    margin: { left: marginX, right: marginX },
    headStyles: { fillColor: [8, 15, 29], textColor: [244, 243, 239] },
    styles: { fontSize: 8.5, cellPadding: 5 },
    head: [["Dimension", "Weight", "Raw", "Weighted", "Rationale"]],
    body: score.dimension_scores.map((d) => [
      d.dimension.replaceAll("_", " "),
      d.weight.toFixed(2),
      d.raw_score.toFixed(2),
      d.weighted_score.toFixed(3),
      d.rationale,
    ]),
  });

  y =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? y + 90;
  y += 20;

  // Evidence Inventory
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Evidence Inventory", marginX, y);
  autoTable(doc, {
    startY: y + 8,
    margin: { left: marginX, right: marginX },
    headStyles: { fillColor: [49, 93, 145], textColor: [255, 255, 255] },
    styles: { fontSize: 8, cellPadding: 5 },
    head: [["Type", "Status", "Signal", "SHA-256 Prefix", "Title / Notes"]],
    body:
      claim.evidence.length > 0
        ? claim.evidence.map((e) => [
            e.evidence_type,
            e.status,
            e.technical_score != null ? e.technical_score.toFixed(2) : "—",
            e.content_hash ? `${e.content_hash.slice(0, 12)}...` : "None",
            e.title || e.filename || "—",
          ])
        : [["—", "No evidence attached", "—", "—", "—"]],
  });

  y =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? y + 60;
  y += 18;

  // Claim Intelligence flags
  if (intel.findings.length > 0) {
    if (y > 680) {
      doc.addPage();
      y = 50;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Rule-Based Claim Intelligence Findings", marginX, y);
    autoTable(doc, {
      startY: y + 8,
      margin: { left: marginX, right: marginX },
      headStyles: { fillColor: [101, 80, 160], textColor: [255, 255, 255] },
      styles: { fontSize: 8, cellPadding: 5 },
      head: [["Phrase", "Severity", "Assessment Follow-up Question"]],
      body: intel.findings.map((f) => [
        `"${f.matched_phrase}"`,
        f.severity.toUpperCase(),
        f.question,
      ]),
    });
    y =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? y + 60;
    y += 18;
  }

  // Disclaimer
  if (y > 720) {
    doc.addPage();
    y = 50;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Recommendations", marginX, y);
  y += 12;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  for (const rec of score.recommendations) {
    const lines = doc.splitTextToSize(`• ${rec}`, pageWidth - marginX * 2);
    if (y + lines.length * 11 > 780) {
      doc.addPage();
      y = 50;
    }
    doc.text(lines, marginX, y);
    y += lines.length * 11 + 2;
  }

  y += 10;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const disc = doc.splitTextToSize(
    "Disclaimer: Evidence-based decision-support output only. Heuristic checks and rule-based claim flags are not cryptographic proof, legal advice, or formal conformity assessment under the EU AI Act, NIST AI RMF, or ISO/IEC 42001.",
    pageWidth - marginX * 2
  );
  doc.text(disc, marginX, Math.min(y, 785));

  const filename = `${slugifyVendor(claim.vendor_name)}_vendorproof_report.pdf`;
  doc.save(filename);
  return filename;
}

export async function exportDocxReport(
  claim: VendorClaim,
  score: ClaimScore
): Promise<string> {
  const cat = CLAIM_CATEGORIES[claim.claim_category];
  const intel = analyzeClaimStatement(
    claim.claim_statement,
    claim.claimed_mechanisms
  );

  const cell = (text: string, bold = false) =>
    new TableCell({
      children: [
        new Paragraph({
          children: [new TextRun({ text, bold, size: 19 })],
        }),
      ],
    });

  const summaryTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ children: [cell("Field", true), cell("Value", true)] }),
      new TableRow({ children: [cell("Vendor"), cell(claim.vendor_name)] }),
      new TableRow({
        children: [cell("Product / Service"), cell(claim.product_or_service)],
      }),
      new TableRow({
        children: [cell("Claim Category"), cell(cat?.title ?? claim.claim_category)],
      }),
      new TableRow({
        children: [
          cell("Overall Score"),
          cell(`${score.overall_score.toFixed(1)} / 100`, true),
        ],
      }),
      new TableRow({
        children: [
          cell("Decision Band"),
          cell(
            score.uncapped_band !== score.decision_band
              ? `${score.decision_band} (capped from ${score.uncapped_band})`
              : score.decision_band,
            true
          ),
        ],
      }),
      new TableRow({
        children: [
          cell("Evidence Coverage"),
          cell(`${Math.round(score.evidence_coverage * 100)}%`),
        ],
      }),
    ],
  });

  const dimTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          cell("Dimension", true),
          cell("Weight", true),
          cell("Raw", true),
          cell("Weighted", true),
          cell("Rationale", true),
        ],
      }),
      ...score.dimension_scores.map(
        (d) =>
          new TableRow({
            children: [
              cell(d.dimension.replaceAll("_", " ")),
              cell(d.weight.toFixed(2)),
              cell(d.raw_score.toFixed(2)),
              cell(d.weighted_score.toFixed(3)),
              cell(d.rationale),
            ],
          })
      ),
    ],
  });

  const evidenceTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          cell("Artifact Type", true),
          cell("Status", true),
          cell("Signal", true),
          cell("SHA-256 Prefix", true),
        ],
      }),
      ...(claim.evidence.length > 0
        ? claim.evidence.map(
            (e) =>
              new TableRow({
                children: [
                  cell(e.evidence_type),
                  cell(e.status),
                  cell(
                    e.technical_score != null ? e.technical_score.toFixed(2) : "—"
                  ),
                  cell(e.content_hash ? `${e.content_hash.slice(0, 12)}...` : "None"),
                ],
              })
          )
        : [
            new TableRow({
              children: [
                cell("None attached"),
                cell("—"),
                cell("—"),
                cell("—"),
              ],
            }),
          ]),
    ],
  });

  const children: Array<Paragraph | Table> = [
    new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [
        new TextRun({
          text: "VENDORPROOF AI — Claim-to-Proof Report",
          bold: true,
          size: 32,
          color: "C8A96B",
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Cloud Dynasty  ·  Scored ${score.scored_at.replace("T", " ").slice(0, 19)} UTC`,
          size: 18,
          color: "64748B",
        }),
      ],
    }),
    new Paragraph({ text: "" }),
    new Paragraph({
      text: "Executive Summary",
      heading: HeadingLevel.HEADING_2,
    }),
    summaryTable,
    new Paragraph({ text: "" }),
    new Paragraph({
      text: "Claim Statement",
      heading: HeadingLevel.HEADING_2,
    }),
    new Paragraph({
      children: [new TextRun({ text: claim.claim_statement || "—", italics: true })],
    }),
    new Paragraph({ text: "" }),
    new Paragraph({
      text: "Dimension Scores",
      heading: HeadingLevel.HEADING_2,
    }),
    dimTable,
    new Paragraph({ text: "" }),
    new Paragraph({
      text: "Evidence Inventory",
      heading: HeadingLevel.HEADING_2,
    }),
    evidenceTable,
  ];

  if (score.gate_flags.length > 0) {
    children.push(
      new Paragraph({ text: "" }),
      new Paragraph({
        text: "Mandatory Compliance Gates",
        heading: HeadingLevel.HEADING_2,
      }),
      ...score.gate_flags.map(
        (g) =>
          new Paragraph({
            text: `• [${g.capped_band}] ${g.code}: ${g.reason}`,
          })
      )
    );
  }

  if (intel.findings.length > 0) {
    children.push(
      new Paragraph({ text: "" }),
      new Paragraph({
        text: "Rule-Based Claim Intelligence Findings",
        heading: HeadingLevel.HEADING_2,
      }),
      ...intel.findings.map(
        (f) =>
          new Paragraph({
            text: `• "${f.matched_phrase}" (${f.severity}): ${f.question}`,
          })
      )
    );
  }

  children.push(
    new Paragraph({ text: "" }),
    new Paragraph({
      text: "Recommendations",
      heading: HeadingLevel.HEADING_2,
    }),
    ...score.recommendations.map(
      (r) => new Paragraph({ text: `• ${r}` })
    ),
    new Paragraph({ text: "" }),
    new Paragraph({
      children: [
        new TextRun({
          text: "Disclaimer: Evidence-based decision-support output only. Heuristic analysis is not legal advice, certification, or cryptographic verification under the EU AI Act, NIST AI RMF, or ISO/IEC 42001.",
          italics: true,
          size: 16,
          color: "64748B",
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });
  const blob = await Packer.toBlob(doc);
  const filename = `${slugifyVendor(claim.vendor_name)}_vendorproof_report.docx`;
  triggerBlobDownload(blob, filename);
  return filename;
}
