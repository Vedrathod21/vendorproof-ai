import { useMemo, useState } from "react";
import {
  buildComplianceKnowledgeGraph,
  runWhatIfSimulation,
  type GraphNode,
  type SavedReview,
  type SimulationOptions,
  type VendorClaim,
} from "../vendorproof";
import { bandTextColor, downloadTextFile } from "./ui";

interface GraphSimViewProps {
  reviews: SavedReview[];
  activeClaim: VendorClaim;
}

const NODE_COLORS: Record<string, { fill: string; stroke: string; text: string }> = {
  vendor: { fill: "#101827", stroke: "#C8A96B", text: "#F4F3EF" },
  evidence: { fill: "#0D1526", stroke: "#315D91", text: "#D9E0E8" },
  framework: { fill: "#0D1526", stroke: "#6550A0", text: "#E2DCF5" },
  gate: { fill: "#221016", stroke: "#F59E0B", text: "#FCD34D" },
};

export function GraphSimView({ reviews, activeClaim }: GraphSimViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [copiedMermaid, setCopiedMermaid] = useState(false);

  const [simClaimId, setSimClaimId] = useState<string>(
    reviews[0]?.claim.id ?? activeClaim.id
  );
  const [options, setOptions] = useState<SimulationOptions>({
    supplyMissingRequired: true,
    addIndependentAudit: false,
    removeRejectedFlags: false,
    expireAllEvidence: false,
  });

  const graph = useMemo(
    () => buildComplianceKnowledgeGraph(reviews),
    [reviews]
  );

  // Clean 3-column SVG layout: Vendors | Evidence & Gates | Frameworks
  const layout = useMemo(() => {
    const colVendors = graph.nodes.filter((n) => n.kind === "vendor");
    const colMiddle = graph.nodes.filter(
      (n) => n.kind === "evidence" || n.kind === "gate"
    );
    const colFrameworks = graph.nodes.filter((n) => n.kind === "framework");

    const maxRows = Math.max(
      colVendors.length,
      colMiddle.length,
      colFrameworks.length,
      1
    );
    const rowGap = 44;
    const topPad = 48;
    const height = Math.max(300, topPad + maxRows * rowGap + 24);
    const width = 920;

    const coords = new Map<string, { x: number; y: number }>();
    const placeColumn = (items: GraphNode[], x: number) => {
      const span = height - topPad - 24;
      items.forEach((item, idx) => {
        const y =
          items.length === 1
            ? topPad + span / 2
            : topPad + (idx / (items.length - 1)) * span;
        coords.set(item.id, { x, y });
      });
    };

    placeColumn(colVendors, 120);
    placeColumn(colMiddle, 460);
    placeColumn(colFrameworks, 800);

    return { width, height, coords };
  }, [graph]);

  const selectedNode =
    graph.nodes.find((n) => n.id === selectedNodeId) ?? null;

  const connectedEdges = useMemo(
    () =>
      selectedNode
        ? graph.edges.filter(
            (e) => e.from === selectedNode.id || e.to === selectedNode.id
          )
        : [],
    [graph.edges, selectedNode]
  );

  const claimOptions = useMemo(() => {
    const list: Array<{ id: string; label: string; claim: VendorClaim }> =
      reviews.map((r) => ({
        id: r.claim.id,
        label: `${r.claim.vendor_name} — ${r.claim.product_or_service}`,
        claim: r.claim,
      }));
    if (!list.some((o) => o.id === activeClaim.id)) {
      list.unshift({
        id: activeClaim.id,
        label: `${activeClaim.vendor_name || "Draft"} — ${activeClaim.product_or_service || "AI Product"} (Active)`,
        claim: activeClaim,
      });
    }
    return list;
  }, [reviews, activeClaim]);

  const simClaim =
    claimOptions.find((o) => o.id === simClaimId)?.claim ??
    claimOptions[0]?.claim ??
    activeClaim;

  const simResult = useMemo(
    () => runWhatIfSimulation(simClaim, options),
    [simClaim, options]
  );

  const handleCopyMermaid = async () => {
    try {
      await navigator.clipboard.writeText(graph.mermaid);
      setCopiedMermaid(true);
      window.setTimeout(() => setCopiedMermaid(false), 2000);
    } catch {
      setCopiedMermaid(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Knowledge Graph Section */}
      <section className="overflow-hidden rounded-md border border-[#1E293B] bg-[#080F1D]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] px-5 py-4">
          <div>
            <h2 className="text-2xl font-medium text-[#C8A96B]">
              Compliance Knowledge Graph
            </h2>
            <p className="mt-0.5 text-xs text-[#929CAB]">
              Live relationships across {graph.nodes.length} nodes and{" "}
              {graph.edges.length} edges derived from saved vendor reviews.
              Click any node to inspect links.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMermaid}
              className="cursor-pointer whitespace-nowrap rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-1.5 text-xs font-medium text-[#D9E0E8] hover:border-[#C8A96B]"
            >
              {copiedMermaid ? "Copied Mermaid" : "Copy Mermaid"}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  graph.mermaid,
                  "vendorproof_knowledge_graph.mmd",
                  "text/plain"
                )
              }
              className="cursor-pointer whitespace-nowrap rounded-md border border-[#C8A96B]/70 bg-[#0D1526] px-3 py-1.5 text-xs font-medium text-[#C8A96B] hover:bg-[#C8A96B] hover:text-[#030509]"
            >
              Export .mmd
            </button>
          </div>
        </div>

        <div className="overflow-x-auto bg-[#030509] p-4">
          {graph.nodes.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#929CAB]">
              Save at least one vendor review to render the knowledge graph.
            </p>
          ) : (
            <svg
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              className="mx-auto w-full min-w-[680px]"
              role="img"
              aria-label="Vendor compliance knowledge graph"
            >
              {/* Column headers */}
              <text
                x={120}
                y={22}
                textAnchor="middle"
                fill="#929CAB"
                fontSize={11}
              >
                VENDORS
              </text>
              <text
                x={460}
                y={22}
                textAnchor="middle"
                fill="#929CAB"
                fontSize={11}
              >
                EVIDENCE &amp; MANDATORY GATES
              </text>
              <text
                x={800}
                y={22}
                textAnchor="middle"
                fill="#929CAB"
                fontSize={11}
              >
                FRAMEWORKS
              </text>

              {/* Edges */}
              {graph.edges.map((edge, idx) => {
                const a = layout.coords.get(edge.from);
                const b = layout.coords.get(edge.to);
                if (!a || !b) return null;
                const active =
                  !selectedNodeId ||
                  edge.from === selectedNodeId ||
                  edge.to === selectedNodeId;
                const stroke =
                  edge.kind === "rejected"
                    ? "#EF4444"
                    : edge.kind === "missing"
                    ? "#F59E0B"
                    : edge.kind === "capped_by"
                    ? "#FB923C"
                    : edge.kind === "maps_to"
                    ? "#6550A0"
                    : "#315D91";
                return (
                  <path
                    key={`${edge.from}-${edge.to}-${idx}`}
                    d={`M ${a.x} ${a.y} C ${(a.x + b.x) / 2} ${a.y}, ${(a.x + b.x) / 2} ${b.y}, ${b.x} ${b.y}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={active ? 1.5 : 0.75}
                    strokeOpacity={active ? 0.85 : 0.16}
                    strokeDasharray={
                      edge.kind === "missing" || edge.kind === "rejected"
                        ? "4 4"
                        : undefined
                    }
                  />
                );
              })}

              {/* Nodes */}
              {graph.nodes.map((node) => {
                const pos = layout.coords.get(node.id);
                if (!pos) return null;
                const style = NODE_COLORS[node.kind] ?? NODE_COLORS.evidence;
                const isSelected = selectedNodeId === node.id;
                const boxW = node.kind === "evidence" || node.kind === "gate" ? 196 : 164;
                const truncated =
                  node.label.length > 24
                    ? `${node.label.slice(0, 23)}…`
                    : node.label;
                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x - boxW / 2}, ${pos.y - 14})`}
                    onClick={() =>
                      setSelectedNodeId(isSelected ? null : node.id)
                    }
                    className="cursor-pointer"
                  >
                    <rect
                      width={boxW}
                      height={28}
                      rx={5}
                      fill={style.fill}
                      stroke={isSelected ? "#F4F3EF" : style.stroke}
                      strokeWidth={isSelected ? 2 : 1}
                    />
                    <text
                      x={boxW / 2}
                      y={18}
                      textAnchor="middle"
                      fill={style.text}
                      fontSize={10.5}
                      fontFamily="Manrope, sans-serif"
                    >
                      {truncated}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {/* Selected Node Inspector */}
        {selectedNode && (
          <div className="border-t border-[#1E293B] bg-[#0D1526] px-5 py-3 text-xs">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium text-[#F4F3EF]">
                <span className="mr-2 font-[family-name:var(--font-mono)] uppercase text-[#C8A96B]">
                  {selectedNode.kind}
                </span>
                {selectedNode.label}
              </p>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                className="cursor-pointer text-[#929CAB] hover:text-[#F4F3EF]"
              >
                Clear selection
              </button>
            </div>
            <p className="mt-1 text-[#929CAB]">
              {selectedNode.detail} · {connectedEdges.length} connected edge(s).
            </p>
          </div>
        )}
      </section>

      {/* What-If Simulation Lab */}
      <section className="rounded-md border border-[#1E293B] bg-[#080F1D]">
        <div className="border-b border-[#1E293B] px-5 py-4">
          <h2 className="text-2xl font-medium text-[#C8A96B]">
            What-If Scenario Simulation Lab
          </h2>
          <p className="mt-0.5 text-xs text-[#929CAB]">
            SIMULATED SCENARIO — Runs counterfactual inputs through the live
            scoring engine without modifying saved vendor reviews.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-5">
            <div>
              <label
                htmlFor="sim-claim"
                className="mb-1.5 block text-xs text-[#D9E0E8]"
              >
                Baseline vendor review
              </label>
              <select
                id="sim-claim"
                value={simClaim.id}
                onChange={(e) => setSimClaimId(e.target.value)}
                className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
              >
                {claimOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5 text-xs text-[#D9E0E8]">
              {(
                [
                  [
                    "supplyMissingRequired",
                    "Supply all missing required evidence (simulated tech score 0.78)",
                  ],
                  [
                    "addIndependentAudit",
                    "Add independent third-party lab audit (simulated verified 0.90)",
                  ],
                  [
                    "removeRejectedFlags",
                    "Remediate & clear rejected artifact flags",
                  ],
                  [
                    "expireAllEvidence",
                    "Stress scenario: expire all attached artifacts",
                  ],
                ] as Array<[keyof SimulationOptions, string]>
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2.5 hover:border-[#C8A96B]/50"
                >
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        [key]: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-3.5 w-3.5 accent-[#C8A96B]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Results */}
          <div className="space-y-4 lg:col-span-7">
            <div className="grid grid-cols-2 border border-[#1E293B] bg-[#030509] sm:grid-cols-4">
              <div className="border-b border-r border-[#1E293B] p-4 sm:border-b-0">
                <p className="text-[11px] text-[#929CAB]">Baseline Score</p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-[#F4F3EF]">
                  {simResult.baseline.overall_score.toFixed(1)}
                </p>
                <p
                  className={`text-[11px] font-medium ${bandTextColor(
                    simResult.baseline.decision_band
                  )}`}
                >
                  {simResult.baseline.decision_band}
                </p>
              </div>
              <div className="border-b border-[#1E293B] p-4 sm:border-b-0 sm:border-r">
                <p className="text-[11px] text-[#929CAB]">Simulated Score</p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-[#C8A96B]">
                  {simResult.simulated.overall_score.toFixed(1)}
                </p>
                <p
                  className={`text-[11px] font-medium ${bandTextColor(
                    simResult.simulated.decision_band
                  )}`}
                >
                  {simResult.simulated.decision_band}
                </p>
              </div>
              <div className="border-r border-[#1E293B] p-4">
                <p className="text-[11px] text-[#929CAB]">Score Delta</p>
                <p
                  className={`mt-1 font-[family-name:var(--font-mono)] text-2xl tabular-nums ${
                    simResult.scoreDelta > 0
                      ? "text-emerald-300"
                      : simResult.scoreDelta < 0
                      ? "text-red-400"
                      : "text-[#AAB7C8]"
                  }`}
                >
                  {simResult.scoreDelta >= 0 ? "+" : ""}
                  {simResult.scoreDelta.toFixed(1)}
                </p>
              </div>
              <div className="p-4">
                <p className="text-[11px] text-[#929CAB]">Coverage Delta</p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-[#F4F3EF]">
                  {simResult.coverageDelta >= 0 ? "+" : ""}
                  {Math.round(simResult.coverageDelta * 100)}%
                </p>
              </div>
            </div>

            <div className="rounded-md border border-[#1E293B] bg-[#030509] p-4 text-xs leading-relaxed text-[#D9E0E8]">
              <p className="font-medium text-[#C8A96B]">Gate Impact Analysis</p>
              <p className="mt-2">
                <span className="text-[#929CAB]">Gates resolved: </span>
                {simResult.gatesResolved.length > 0 ? (
                  <span className="text-emerald-300">
                    {simResult.gatesResolved.join(", ")}
                  </span>
                ) : (
                  "None"
                )}
              </p>
              <p className="mt-1">
                <span className="text-[#929CAB]">New gates triggered: </span>
                {simResult.gatesAdded.length > 0 ? (
                  <span className="text-amber-300">
                    {simResult.gatesAdded.join(", ")}
                  </span>
                ) : (
                  "None"
                )}
              </p>
              <p className="mt-1">
                <span className="text-[#929CAB]">Band transition: </span>
                {simResult.bandChanged
                  ? `${simResult.baseline.decision_band} → ${simResult.simulated.decision_band}`
                  : `Unchanged (${simResult.baseline.decision_band})`}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
