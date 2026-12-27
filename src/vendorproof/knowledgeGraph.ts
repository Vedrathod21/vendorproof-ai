/**
 * Dynamic Compliance Knowledge Graph Builder.
 * Derives nodes and typed edges directly from saved vendor reviews, attached
 * evidence artifacts, frameworks, and active mandatory decision gates.
 * Supports SVG rendering and Mermaid diagram source export.
 */

import { CLAIM_CATEGORIES } from "./frameworks";
import { EvidenceStatus, isEvidenceExpired } from "./models";
import type { SavedReview } from "./samples";

export type GraphNodeKind =
  | "vendor"
  | "framework"
  | "evidence"
  | "gate";

export interface GraphNode {
  id: string;
  label: string;
  kind: GraphNodeKind;
  detail: string;
  band?: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  label: string;
  kind: "maps_to" | "supported_by" | "missing" | "rejected" | "capped_by";
}

export interface ComplianceGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  mermaid: string;
}

function safeMermaidId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 40);
}

function safeMermaidLabel(raw: string): string {
  return raw.replace(/["`\[\](){}]/g, " ").replace(/\s+/g, " ").trim().slice(0, 42);
}

export function buildComplianceKnowledgeGraph(
  reviews: SavedReview[]
): ComplianceGraph {
  const nodesMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];

  const addNode = (node: GraphNode) => {
    if (!nodesMap.has(node.id)) {
      nodesMap.set(node.id, node);
    }
  };

  for (const r of reviews) {
    const vId = `v_${r.id}`;
    const cat = CLAIM_CATEGORIES[r.claim.claim_category];
    addNode({
      id: vId,
      label: r.claim.vendor_name,
      kind: "vendor",
      band: r.score.decision_band,
      detail: `${r.claim.product_or_service} · Score ${r.score.overall_score.toFixed(1)} (${r.score.decision_band})`,
    });

    // Frameworks targeted (fall back to primary lens if unset)
    const fwList =
      r.claim.frameworks_targeted.length > 0
        ? r.claim.frameworks_targeted
        : r.score.framework_alignment.primary
        ? [r.score.framework_alignment.primary]
        : cat?.primary_framework
        ? [cat.primary_framework]
        : [];
    for (const fw of fwList) {
      const fId = `f_${safeMermaidId(fw)}`;
      addNode({
        id: fId,
        label: fw,
        kind: "framework",
        detail: `Targeted compliance framework (${fw})`,
      });
      edges.push({
        from: vId,
        to: fId,
        label: "maps to",
        kind: "maps_to",
      });
    }

    // Evidence present
    for (const ev of r.claim.evidence) {
      const eId = `e_${safeMermaidId(ev.evidence_type)}`;
      const expired = isEvidenceExpired(ev);
      addNode({
        id: eId,
        label: ev.evidence_type.replace(/_/g, " "),
        kind: "evidence",
        detail: `Evidence type: ${ev.evidence_type}`,
      });
      edges.push({
        from: vId,
        to: eId,
        label:
          ev.status === EvidenceStatus.REJECTED
            ? "rejected"
            : expired
            ? "expired"
            : "evidenced by",
        kind:
          ev.status === EvidenceStatus.REJECTED || expired
            ? "rejected"
            : "supported_by",
      });
    }

    // Required evidence missing
    const presentTypes = new Set(r.claim.evidence.map((e) => e.evidence_type));
    for (const req of cat?.required_evidence ?? []) {
      if (!presentTypes.has(req)) {
        const eId = `e_${safeMermaidId(req)}`;
        addNode({
          id: eId,
          label: req.replace(/_/g, " "),
          kind: "evidence",
          detail: `Required evidence type: ${req}`,
        });
        edges.push({
          from: vId,
          to: eId,
          label: "missing",
          kind: "missing",
        });
      }
    }

    // Active mandatory gate flags
    for (const gate of r.score.gate_flags ?? []) {
      const gId = `g_${safeMermaidId(gate.code)}`;
      addNode({
        id: gId,
        label: gate.code.replace(/^GATE_/, ""),
        kind: "gate",
        detail: gate.reason,
      });
      edges.push({
        from: vId,
        to: gId,
        label: `capped ${gate.capped_band}`,
        kind: "capped_by",
      });
    }
  }

  const nodes = Array.from(nodesMap.values());

  const mermaidLines = ["graph LR"];
  for (const n of nodes) {
    const id = safeMermaidId(n.id);
    const lbl = safeMermaidLabel(n.label);
    if (n.kind === "vendor") mermaidLines.push(`  ${id}["${lbl}"]`);
    else if (n.kind === "framework") mermaidLines.push(`  ${id}{{"${lbl}"}}`);
    else if (n.kind === "gate") mermaidLines.push(`  ${id}(("${lbl}"))`);
    else mermaidLines.push(`  ${id}("${lbl}")`);
  }
  for (const e of edges) {
    const arrow = e.kind === "missing" || e.kind === "rejected" ? "-.->" : "-->";
    mermaidLines.push(
      `  ${safeMermaidId(e.from)} ${arrow}|${safeMermaidLabel(e.label)}| ${safeMermaidId(e.to)}`
    );
  }

  return {
    nodes,
    edges,
    mermaid: mermaidLines.join("\n"),
  };
}
