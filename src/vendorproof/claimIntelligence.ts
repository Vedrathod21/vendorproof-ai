/**
 * Deterministic Claim Intelligence Engine.
 * Analyzes natural-language vendor AI compliance claims for absolute statements,
 * ambiguous terminology, modalities, feasibility concerns, and structured follow-up questions.
 *
 * Honesty notice: Rule-based linguistic analysis only — never treat output as verified fact.
 */

export interface ClaimFinding {
  id: string;
  kind: "absolute_claim" | "ambiguous_term" | "feasibility_concern" | "unsupported_assertion";
  severity: "high" | "medium" | "low";
  matched_phrase: string;
  explanation: string;
  question: string;
}

export interface ClaimIntelligenceReport {
  analyzed_at: string;
  engine: "deterministic-rules-v1";
  modalities: string[];
  extracted_mechanisms: string[];
  findings: ClaimFinding[];
  questions: string[];
  risk_summary: "Elevated" | "Moderate" | "Low";
  disclaimer: string;
}

const ABSOLUTE_PATTERNS: Array<{
  regex: RegExp;
  label: string;
  explanation: string;
  question: string;
}> = [
  {
    regex: /\b100%\s*(?:compliant|secure|accurate|detectable|robust|reliable)?/i,
    label: "100% absolute guarantee",
    explanation:
      "Absolute 100% guarantees are rarely defensible for probabilistic AI systems or watermarking schemes.",
    question:
      "What empirical evaluation bounds, confidence intervals, and known failure rates support the '100%' claim?",
  },
  {
    regex: /\b(?:completely|totally|fully)\s+(?:undetectable|unbreakable|impossible to remove|tamper[- ]proof|immune|compliant)\b/i,
    label: "Absolute durability or compliance claim",
    explanation:
      "Public research demonstrates no watermarking or provenance technique is completely immune to removal, spoofing, or re-encoding.",
    question:
      "Which adversarial removal, stripping, paraphrase, or spoofing attacks were tested, and what residual bypass rates were observed?",
  },
  {
    regex: /\b(?:guaranteed|always detectable|never fails|zero risk|error[- ]free|foolproof)\b/i,
    label: "Unqualified guarantee",
    explanation:
      "Unqualified operational guarantees obscure residual false-negative and false-positive risk.",
    question:
      "Under what input lengths, transformations, or deployment contexts does the mechanism degrade or fail?",
  },
  {
    regex: /\b(?:all|every)\s+(?:synthetic|generated|output|model)/i,
    label: "Universal coverage assertion",
    explanation:
      "Claims covering 'all' or 'every' output require proof across every modality, API path, fine-tuned checkpoint, and export format.",
    question:
      "Does marking apply uniformly across API, UI, batch exports, streaming endpoints, and all supported modalities (text, image, audio, video)?",
  },
];

const AMBIGUOUS_PATTERNS: Array<{
  regex: RegExp;
  explanation: string;
  question: string;
}> = [
  {
    regex: /\bwhere\s+technically\s+feasible\b/i,
    explanation:
      "Open-ended feasibility qualifier; without a documented boundary, buyers cannot tell which outputs are unmarked.",
    question:
      "Provide a formal technical feasibility matrix listing exactly which models/modalities are marked today and which are excluded.",
  },
  {
    regex: /\b(?:proprietary|industry[- ]leading|state[- ]of[- ]the[- ]art|best[- ]in[- ]class)\b/i,
    explanation:
      "Marketing or closed-source qualifier does not provide verifiable interoperability or third-party auditability.",
    question:
      "Can independent third-party detectors or standards-compliant tools (e.g., C2PA) verify outputs without relying solely on a vendor-only endpoint?",
  },
  {
    regex: /\b(?:aligned\s+with|inspired\s+by|based\s+on)\b/i,
    explanation:
      "Alignment language does not equate to formal certification, accredited audit, or binding regulatory conformity.",
    question:
      "Has alignment been independently audited or certified, and where are the scope exclusions documented?",
  },
  {
    regex: /\b(?:optional|optionally|common\s+transformations|reasonable\s+efforts|where\s+applicable)\b/i,
    explanation:
      "Conditional scope qualifier may leave marking disabled by default or omit key degradation vectors.",
    question:
      "Is the control enabled by default for all enterprise tenants, and which specific transformations were included in testing?",
  },
];

const MECHANISM_DETECTORS: Array<{ label: string; regex: RegExp }> = [
  { label: "C2PA Content Credentials", regex: /\bc2pa|content\s+credentials\b/i },
  { label: "Imperceptible watermark", regex: /\bimperceptible|invisible\s+watermark|synthid\b/i },
  { label: "Statistical text watermark", regex: /\bstatistical\s+watermark|text\s+watermark|synthid[- ]text\b/i },
  { label: "Machine-readable metadata/header", regex: /\bmachine[- ]readable|metadata|header|manifest\b/i },
  { label: "Detection API / endpoint", regex: /\bdetection\s+(?:api|endpoint|tool)|detector\b/i },
  { label: "Visible label / UI disclosure", regex: /\bvisible\s+label|disclosure|disclaimer|banner\b/i },
  { label: "ISO/IEC 42001 AIMS", regex: /\b42001|ai\s+management\s+system|aims\b/i },
  { label: "Risk / impact assessment", regex: /\brisk\s+assessment|impact\s+assessment|dpia|fria\b/i },
];

export function analyzeClaimStatement(
  statement: string,
  claimedMechanisms: string[] = []
): ClaimIntelligenceReport {
  const text = statement.trim();
  const lower = text.toLowerCase();
  const findings: ClaimFinding[] = [];
  const questionsSet = new Set<string>();

  // Modality detection
  const modalities: string[] = [];
  if (/\btext|llm|chat|token|writer|prompt\b/i.test(text) || claimedMechanisms.some((m) => m.toLowerCase().includes("text"))) {
    modalities.push("Text");
  }
  if (/\bimage|photo|pixel|diffusion|visual\b/i.test(text) || claimedMechanisms.some((m) => m.toLowerCase().includes("image"))) {
    modalities.push("Image");
  }
  if (/\bvideo|clip|frame|deepfake\b/i.test(text)) modalities.push("Video");
  if (/\baudio|voice|speech|tts|music\b/i.test(text)) modalities.push("Audio");
  if (modalities.length === 0) modalities.push("Unspecified");

  // Extracted mechanisms
  const extractedMechanisms = MECHANISM_DETECTORS.filter((d) =>
    d.regex.test(text)
  ).map((d) => d.label);

  // 1. Absolute claims
  for (let i = 0; i < ABSOLUTE_PATTERNS.length; i++) {
    const p = ABSOLUTE_PATTERNS[i];
    const match = text.match(p.regex);
    if (match) {
      findings.push({
        id: `abs-${i}`,
        kind: "absolute_claim",
        severity: "high",
        matched_phrase: match[0],
        explanation: `${p.label}: ${p.explanation}`,
        question: p.question,
      });
      questionsSet.add(p.question);
    }
  }

  // 2. Ambiguous phrasing
  for (let i = 0; i < AMBIGUOUS_PATTERNS.length; i++) {
    const p = AMBIGUOUS_PATTERNS[i];
    const match = text.match(p.regex);
    if (match) {
      findings.push({
        id: `amb-${i}`,
        kind: "ambiguous_term",
        severity: "medium",
        matched_phrase: match[0],
        explanation: p.explanation,
        question: p.question,
      });
      questionsSet.add(p.question);
    }
  }

  // 3. Text watermark feasibility concern
  if (modalities.includes("Text") && /\bwatermark|mark\b/i.test(lower)) {
    const q =
      "What are the measured detection recall and false-positive rates for short text, paraphrasing, and cross-language translation?";
    findings.push({
      id: "feas-text",
      kind: "feasibility_concern",
      severity: "high",
      matched_phrase: "Text watermarking",
      explanation:
        "Text watermarks remain technically contested and vulnerable to paraphrasing, translation, and short-text truncation.",
      question: q,
    });
    questionsSet.add(q);
  }

  // 4. Unsupported proprietary detector assertion
  if (/\bproprietary\s+detector|our\s+detector\b/i.test(text) && !/\bfree|public|open|c2pa\b/i.test(text)) {
    const q =
      "Is the detection capability publicly accessible to downstream deployers and regulators at no cost, with documented SLA and rate limits?";
    findings.push({
      id: "unsup-detector",
      kind: "unsupported_assertion",
      severity: "medium",
      matched_phrase: "Proprietary detector",
      explanation:
        "Closed vendor-only detectors restrict independent verification and create lock-in risk under EU AI Act Art. 50.2 expectations.",
      question: q,
    });
    questionsSet.add(q);
  }

  // 5. Missing statement warning
  if (text.length < 20) {
    const q =
      "Provide a concrete claim statement naming the exact models, modalities, marking standards, and detection mechanisms.";
    findings.push({
      id: "unsup-short",
      kind: "unsupported_assertion",
      severity: "high",
      matched_phrase: text || "(empty claim)",
      explanation:
        "Claim statement is too brief to map unambiguously to framework requirements.",
      question: q,
    });
    questionsSet.add(q);
  }

  const highCount = findings.filter((f) => f.severity === "high").length;
  const medCount = findings.filter((f) => f.severity === "medium").length;
  const riskSummary: "Elevated" | "Moderate" | "Low" =
    highCount > 0 ? "Elevated" : medCount > 0 ? "Moderate" : "Low";

  return {
    analyzed_at: new Date().toISOString(),
    engine: "deterministic-rules-v1",
    modalities,
    extracted_mechanisms: extractedMechanisms,
    findings,
    questions: Array.from(questionsSet),
    risk_summary: riskSummary,
    disclaimer:
      "Rule-based linguistic analysis only — do not treat extracted findings as verified facts. Human reviewer sign-off is required.",
  };
}
