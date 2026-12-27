# VENDORPROOF AI — System Architecture

**Cloud Dynasty · Beyond Boundaries. Beyond Time.**

---

## 1. High-Level Architecture

```mermaid
flowchart TB
  subgraph Browser["Client Workbench (React 19 + Vite 6 + Tailwind v4)"]
    UI["Views: Dashboard · Review · Copilot · Registry · Remediation · Requests · Validator · Frameworks · Graph & Sim · Audit"]
    Core["Core Engine (src/vendorproof/*)"]
    Store[("Browser localStorage + SHA-256 Backup/Restore")]
    PDF["Native Binary Exporters (jsPDF + docx)"]
  end

  subgraph Server["Node.js 22 + Express 5 (server.ts)"]
    Health["GET /api/health"]
    Copilot["POST /api/copilot/analyze<br/>Rate Limit + Input Bounds + Prompt-Injection Delimiters"]
  end

  Gemini["Gemini API (GEMINI_API_KEY server-side only)"]

  UI --> Core
  Core --> Store
  Core --> PDF
  UI -->|fetch| Health
  UI -->|fetch| Copilot
  Copilot -->|"@google/genai"| Gemini
```

## 2. Claim-to-Proof Scoring & Mandatory Decision Gate Flow

```mermaid
flowchart LR
  Claim["Vendor Claim & Evidence"] --> Intel["Claim Intelligence Engine<br/>(absolute / ambiguous / feasibility flags)"]
  Claim --> Filter["Accept Filter<br/>Exclude REJECTED & EXPIRED"]
  Filter --> Dims["Weighted Dimension Scoring"]
  Dims --> Uncapped["Uncapped Band"]
  Intel --> Gates{"Mandatory Decision Gates"}
  Claim --> Gates
  Gates -->|"GATE_REJECTED_REQUIRED_EVIDENCE"| CapRem["Cap <= REMEDIATE"]
  Gates -->|"GATE_MISSING_ROBUSTNESS_PROOF"| CapCond1["Cap <= CONDITIONAL"]
  Gates -->|"GATE_UNVERIFIED_ABSOLUTE_CLAIM"| CapCond2["Cap <= CONDITIONAL"]
  Uncapped --> Final["Final Decision Band + Traceable Rationale"]
  CapRem --> Final
  CapCond1 --> Final
  CapCond2 --> Final
```

## 3. Core Module Boundaries (`src/vendorproof/`)

| Module | Responsibility | Verification Tier |
|--------|---------------|-------------------|
| `models.ts` | Types, 6-state evidence lifecycle, expiry helpers | Real |
| `frameworks.ts` | EU AI Act Art. 50, NIST AI RMF, ISO 42001 crosswalk & 21 evidence types | Real |
| `scoring.ts` | Weighted scoring + mandatory gate capping | Real (Deterministic) |
| `claimIntelligence.ts` | Linguistic risk checks & traceable vendor questions | Real (Rule-based) |
| `validation.ts` | Web Crypto SHA-256 hashing & attack-term heuristics | Real Hash + Heuristic Signals |
| `c2paInspector.ts` | Magic bytes, PNG `caBX` / JPEG `APP11` / JUMBF offsets, PDF Info/XMP metadata, JSON manifest parse | Real Structural; Crypto **NOT AVAILABLE** |
| `questionnaire.ts` | Dynamic vendor questionnaire builder & local response tracking | Real |
| `knowledgeGraph.ts` | Live typed node/edge graph + Mermaid `.mmd` export | Real |
| `simulation.ts` | Counterfactual what-if deltas through `scoreClaim()` | Simulated (exact engine math) |
| `remediation.ts` | Deduplicated gap analysis & task lifecycle | Real |
| `audit.ts` | Append-only SHA-256 hash-chained audit trail & verifier | Real (localStorage) |
| `workspace.ts` | Local reviewer profile attribution (not cloud SSO/RBAC) | Local Only |
| `workspaceBackup.ts` | Full workspace JSON backup/restore with SHA-256 integrity check | Real |
| `exportReports.ts` & `masterReport.ts` | Native binary PDF & DOCX generators | Real |

## 4. Security Boundaries

- **Secrets**: `GEMINI_API_KEY` stays strictly in server `process.env`; never sent to the browser or exposed in UI inputs.
- **Prompt Injection Defense**: `POST /api/copilot/analyze` wraps vendor claims and pasted evidence inside `<untrusted_vendor_data>` delimiters, truncates inputs, applies per-IP sliding-window rate limiting, and never lets AI output certify a vendor or modify records.
- **No XSS Injection**: React safe text rendering throughout; HTML report export escapes dynamic fields.
- **Tamper Detection**: Both the Audit Trail and Workspace Backup verify SHA-256 integrity digests before trusting stored/imported data.
- **Honest Status Labeling**: Simulated scenarios, heuristic checks, local profiles, and unavailable PKI/detector integrations are explicitly disclosed in both the UI and exported reports.
