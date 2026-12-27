import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ClaimStatus,
  EvidenceStatus,
  SAMPLE_DOSSIERS,
  analyzeClaimStatement,
  appendAuditEvent,
  buildClaimFromSample,
  buildComplianceKnowledgeGraph,
  computePortfolioRiskIntelligence,
  createWorkspaceBackup,
  generateVendorQuestionnaire,
  inspectBinaryArtifact,
  parseAndVerifyWorkspaceBackup,
  runWhatIfSimulation,
  scoreClaim,
  validateArtifact,
  verifyAuditChain,
  type VendorClaim,
} from "../src/vendorproof";

test("scoring excludes rejected and expired evidence from coverage", () => {
  const base = buildClaimFromSample(SAMPLE_DOSSIERS[0]);
  const modified: VendorClaim = {
    ...base,
    evidence: base.evidence.map((ev, idx) =>
      idx === 0
        ? { ...ev, status: EvidenceStatus.REJECTED }
        : idx === 1
        ? { ...ev, expires_at: "2020-01-01" }
        : ev
    ),
  };

  const baseScore = scoreClaim(base);
  const modScore = scoreClaim(modified);

  assert.ok(
    modScore.evidence_coverage < baseScore.evidence_coverage,
    "Coverage must drop when artifacts are rejected or expired"
  );
  assert.ok(
    modScore.gate_flags.some((g) => g.code === "GATE_REJECTED_REQUIRED_EVIDENCE"),
    "Rejected required artifact must raise GATE_REJECTED_REQUIRED_EVIDENCE"
  );
  assert.ok(
    modScore.decision_band === "REMEDIATE" ||
      modScore.decision_band === "REJECT",
    `Expected capped band <= REMEDIATE, got ${modScore.decision_band}`
  );
});

test("claim intelligence flags absolute claims and text watermark feasibility", () => {
  const intel = analyzeClaimStatement(
    "Our SynthID-style text watermark is 100% compliant and completely undetectable across all outputs.",
    ["SynthID-style text watermark"]
  );

  assert.equal(intel.risk_summary, "Elevated");
  assert.ok(
    intel.findings.some((f) => f.kind === "absolute_claim"),
    "Should flag absolute compliance/durability phrases"
  );
  assert.ok(
    intel.findings.some((f) => f.kind === "feasibility_concern"),
    "Should warn about short/paraphrased text watermark feasibility"
  );
  assert.ok(intel.questions.length > 0, "Should emit follow-up questions");
});

test("binary inspector detects PNG magic bytes, caBX chunk, extension mismatch, and marks crypto NOT_AVAILABLE", () => {
  // Minimal PNG signature + fake caBX chunk marker
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const cabx = Array.from("caBXjumbc2pa").map((c) => c.charCodeAt(0));
  const bytes = new Uint8Array([...pngSig, ...new Array(8).fill(0), ...cabx]);

  const ok = inspectBinaryArtifact("sample.png", bytes);
  assert.equal(ok.detected_format, "PNG");
  assert.equal(ok.signature_match, "match");
  assert.equal(ok.has_jumbf_structure, true);
  assert.equal(ok.cryptographic_signature_status, "NOT_AVAILABLE");
  assert.ok(ok.c2pa_boxes.some((b) => b.label.includes("caBX")));

  const mismatch = inspectBinaryArtifact("fake_report.pdf", bytes);
  assert.equal(mismatch.signature_match, "mismatch");
  assert.equal(mismatch.detected_format, "PNG");
  assert.equal(mismatch.expected_format, "PDF");
});

test("binary inspector extracts real PDF Info metadata and detects XMP packet", () => {
  const samplePdf =
    "%PDF-1.7\n<< /Title (AI Transparency Report) /Author (Vendor Security) /Producer (VendorProof) >>\n<x:xmpmeta></x:xmpmeta>";
  const res = inspectBinaryArtifact(
    "report.pdf",
    new TextEncoder().encode(samplePdf)
  );
  assert.equal(res.detected_format, "PDF");
  assert.equal(res.signature_match, "match");
  assert.equal(res.has_xmp_metadata, true);
  assert.equal(res.extracted_metadata.Title, "AI Transparency Report");
  assert.equal(res.extracted_metadata.Author, "Vendor Security");
  assert.equal(res.extracted_metadata.Producer, "VendorProof");
});

test("validateArtifact extracts attack terms and limitation acknowledgements", () => {
  const text =
    "Robustness report evaluates paraphrase, crop, and compress attacks. Known limitations include short text degradation.";
  const res = validateArtifact(
    "robustness_test_report",
    "robustness.txt",
    new TextEncoder().encode(text),
    ["SynthID-style text watermark"]
  );

  assert.ok(res.matched_attack_terms.includes("paraphrase"));
  assert.ok(res.matched_attack_terms.includes("crop"));
  assert.ok(res.matched_attack_terms.includes("compress"));
  assert.equal(res.acknowledges_limitations, true);
});

test("questionnaire generator produces mandatory items for missing evidence and absolute claims", () => {
  const blankClaim: VendorClaim = {
    id: "claim-test-1",
    vendor_name: "Acme AI",
    product_or_service: "Acme Studio",
    claim_category: "genai_marking",
    claim_statement: "100% compliant and guaranteed watermark durability.",
    claimed_mechanisms: ["C2PA metadata"],
    frameworks_targeted: ["EU AI Act Art. 50", "ISO/IEC 42001:2023"],
    submitted_at: new Date().toISOString(),
    status: ClaimStatus.DRAFT,
    evidence: [],
  };
  const score = scoreClaim(blankClaim);
  const q = generateVendorQuestionnaire(blankClaim, score);

  assert.ok(q.items.length >= 4, "Should produce multiple targeted questions");
  assert.ok(q.items.some((i) => i.mandatory && i.section === "Evidence Gap"));
  assert.ok(q.items.some((i) => i.section === "Claim Integrity"));
  assert.ok(q.items.some((i) => i.reference === "ISO/IEC 42001:2023"));
});

test("workspace backup verifies SHA-256 checksum and rejects tampered snapshots", async () => {
  const backup = await createWorkspaceBackup({
    profile: {
      organization: "Cloud Dynasty",
      reviewerName: "QA Reviewer",
      role: "Auditor",
    },
    reviews: [],
    remediation_tasks: [],
    audit_events: [],
    questionnaire_responses: {},
  });

  const valid = await parseAndVerifyWorkspaceBackup(JSON.stringify(backup));
  assert.equal(valid.ok, true);
  assert.equal(valid.payload?.profile.organization, "Cloud Dynasty");

  const tampered = {
    ...backup,
    payload: {
      ...backup.payload,
      profile: { ...backup.payload.profile, organization: "Tampered Org" },
    },
  };
  const invalid = await parseAndVerifyWorkspaceBackup(JSON.stringify(tampered));
  assert.equal(invalid.ok, false);
  assert.ok(invalid.error?.includes("SHA-256"));
});

test("audit trail SHA-256 chain validates cleanly and detects tampering", async () => {
  let chain = await appendAuditEvent([], {
    actor: "Tester (Auditor)",
    event_type: "review_saved",
    target_id: "r1",
    target_label: "Vendor One",
    summary: "Initial save",
  });
  chain = await appendAuditEvent(chain, {
    actor: "Tester (Auditor)",
    event_type: "report_exported",
    target_id: "r1",
    target_label: "Vendor One",
    summary: "Exported PDF",
  });

  const validCheck = await verifyAuditChain(chain);
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.checked_count, 2);

  const tampered = chain.map((ev, idx) =>
    idx === 0 ? { ...ev, summary: "Altered summary" } : ev
  );
  const tamperedCheck = await verifyAuditChain(tampered);
  assert.equal(tamperedCheck.valid, false);
  assert.equal(tamperedCheck.broken_at_index, 0);
});

test("knowledge graph derives typed vendor, evidence, framework nodes and Mermaid source", () => {
  const claim = buildClaimFromSample(SAMPLE_DOSSIERS[0]);
  const score = scoreClaim(claim);
  const graph = buildComplianceKnowledgeGraph([
    { id: claim.id, claim, score, updated_at: score.scored_at },
  ]);

  assert.ok(graph.nodes.some((n) => n.kind === "vendor"));
  assert.ok(graph.nodes.some((n) => n.kind === "framework"));
  assert.ok(graph.edges.length > 0);
  assert.ok(graph.mermaid.startsWith("graph LR"));
});

test("what-if simulation computes exact score deltas and stress expiry degradation", () => {
  const claim = buildClaimFromSample(SAMPLE_DOSSIERS[0]);
  const stress = runWhatIfSimulation(claim, {
    supplyMissingRequired: false,
    addIndependentAudit: false,
    removeRejectedFlags: false,
    expireAllEvidence: true,
  });

  assert.ok(stress.scoreDelta < 0, "Expiring all artifacts must reduce score");
  assert.ok(stress.coverageDelta < 0, "Expiring all artifacts must drop coverage");
});

test("risk matrix classifies likelihood/impact and evidence freshness accurately", () => {
  const base = buildClaimFromSample(SAMPLE_DOSSIERS[0]);
  const updated: VendorClaim = {
    ...base,
    evidence: base.evidence.map((ev, idx) =>
      idx === 0
        ? { ...ev, expires_at: "2026-12-31" }
        : idx === 1
        ? { ...ev, expires_at: "2020-01-01" }
        : idx === 2
        ? { ...ev, status: EvidenceStatus.REJECTED }
        : { ...ev, expires_at: "2028-01-01" }
    ),
  };
  const score = scoreClaim(updated);
  const intel = computePortfolioRiskIntelligence(
    [{ id: updated.id, claim: updated, score, updated_at: score.scored_at }],
    "2026-12-15T00:00:00Z"
  );

  assert.equal(intel.entries.length, 1);
  assert.equal(intel.entries[0].likelihood, "high");
  assert.equal(intel.freshness.expiring_soon, 1);
  assert.equal(intel.freshness.expired, 1);
  assert.equal(intel.freshness.rejected, 1);
  assert.equal(intel.freshness.total, updated.evidence.length);
});
