# VENDORPROOF AI — Technical Audit & Phased Evolution Roadmap

**Cloud Dynasty · Beyond Boundaries. Beyond Time.**

---

## 1. Current Architecture Audit

The repository currently runs as a client-side **React 19 + Vite 6 + TypeScript + Tailwind CSS v4** workbench on Node.js 22 (migrated from the original Python/Streamlit prototype so it operates cleanly in AI Studio's web runtime).

### What Already Works (Verified)
- **Claim-to-Proof Scoring Engine (`src/vendorproof/scoring.ts`)**: Weighted dimension scoring across 5 claim categories (EU AI Act Art. 50.1/50.2/50.4, NIST AI RMF 1.0, ISO/IEC 42001:2023) with deterministic outputs and decision bands (`APPROVE`, `CONDITIONAL`, `REMEDIATE`, `REJECT`).
- **Evidence Catalog & Framework Crosswalk (`src/vendorproof/frameworks.py` → `frameworks.ts`)**: 21 structured evidence artifact definitions and mappings to EU AI Act Article 50 obligations, NIST AI RMF functions, and ISO/IEC 42001 clauses.
- **Artifact Inspection (`src/vendorproof/validation.ts`)**: Real Web Crypto SHA-256 digest generation (`crypto.subtle.digest`) and deterministic heuristic checks (filename, attack-resistance category matching across 7 vectors, limitation disclosure signals, C2PA keyword detection).
- **Report Generation (`src/vendorproof/report.ts`)**: Downloadable Markdown and Cloud Dynasty–styled HTML reports with XSS escaping.
- **Persistence (`src/vendorproof/storage.ts`)**: Browser `localStorage` persistence for the Vendor Registry, Remediation Tracker, and Audit Trail.

### Bugs Discovered & Fixed in This Cycle
1. **Evidence coverage inflation bug (`scoring.ts`)**: Previously, `evidence_coverage` counted all attached artifacts including `REJECTED` ones, while `_score_presence` properly excluded them. Fixed so only accepted, non-expired required artifacts contribute to coverage.
2. **Aggregate score overriding critical mandatory failures (`scoring.ts`)**: Previously, a claim with rejected mandatory evidence or missing robustness proof could still receive an elevated decision band. Added explicit **Mandatory Decision Gates** (`GATE_REJECTED_REQUIRED_EVIDENCE`, `GATE_MISSING_ROBUSTNESS_PROOF`, `GATE_UNVERIFIED_ABSOLUTE_CLAIM`) that cap the band transparently and expose the reason.
3. **Evidence lifecycle granularity (`models.ts`)**: Expanded status lifecycle to distinguish `uploaded`, `provided`, `partial`, `technically_verified`, `verified`, and `rejected`, plus optional expiry dates and version fields.

### Real vs. Simulated vs. Not Available
| Capability | Current Status | Notes |
|------------|---------------|-------|
| SHA-256 content hashing | **REAL** | Computed via Web Crypto API (`crypto.subtle.digest`) |
| Hash-chained audit log integrity | **REAL** | In-browser SHA-256 prev-hash chain verification |
| Duplicate artifact detection | **REAL** | Exact SHA-256 comparison across saved reviews |
| Claim linguistic risk checks | **REAL (Rule-based)** | Deterministic regex/pattern engine; not LLM inference |
| C2PA / container inspection | **REAL (Structural) + NOT AVAILABLE (Crypto)** | Magic-byte checks, PNG `caBX` / JPEG `APP11` / JUMBF box offsets, and JSON manifest parsing are real; X.509/COSE signature chain trust verification is NOT AVAILABLE without PKI/SDK |
| Watermark detection | **NOT AVAILABLE** | No live vendor detector / SynthID API connected |
| PDF / DOCX native export | **REAL** | Client-side binary rendering via `jspdf`, `jspdf-autotable`, and `docx` |
| AI Compliance Copilot | **REAL (Server-side)** | Express proxy (`POST /api/copilot/analyze`) using Gemini Interactions API with rate limiting and `<untrusted_vendor_data>` isolation |
| Local workspace profile | **LOCAL ONLY** | Reviewer name, organization, and role attribution stored in browser `localStorage` (not cloud auth/RBAC) |
| Multi-tenant RBAC / SSO & DB | **FUTURE (Backend)** | Requires hosted database, server-side identity provider, and signed server audit storage |

---

## 2. Prioritized Roadmap

### Completed in This Release
- **Enterprise Dashboard 2.0**: Live metrics, risk distribution chart, framework breakdown, critical alerts, upcoming deadlines, and recent audit activity derived strictly from real state.
- **Claim Intelligence Engine**: Rule-based detection of absolute claims (`100%`, `guaranteed`, `completely undetectable`), ambiguous qualifiers, modality extraction, text-watermark feasibility warnings, and traceable vendor questions.
- **Mandatory Decision Gates & Expiry Checks**: Prevents aggregate scores from overriding critical gaps.
- **Automated Gap Analysis & Remediation Tracker**: Deduplicated task generation, severity/status workflow, owner/deadline tracking, persisted locally.
- **Append-Only Audit Trail**: SHA-256 hash-chained log with live integrity verification, search, filter, and JSON/CSV export attributed to the local workspace profile.
- **Duplicate Evidence Detection**: Cross-registry SHA-256 duplicate alerting inside Claim Review.
- **Native PDF & DOCX Report Export**: Binary downloads directly from Claim Review with audit logging.
- **Binary Container & C2PA/JUMBF Box Inspector**: Magic-byte validation, extension mismatch checks, PNG `caBX` / JPEG `APP11` / JUMBF box scanning, and explicit `NOT AVAILABLE` marking for cryptographic trust validation.
- **Server-Side AI Compliance Copilot**: Optional Express endpoint (`POST /api/copilot/analyze`) calling Gemini server-side with rate limiting, input bounds, prompt-injection delimiters, and zero client API-key exposure.

### Remaining Stages (Require Hosted Infrastructure / PKI)
1. **Hosted Multi-Tenant Database & Object Storage**: Persistent database migrations, org isolation, and encrypted binary evidence storage.
2. **Cryptographic C2PA & Live Detector Verification**: Server-side X.509/COSE trust-list verification (`c2pa-node` / `c2pa-rs`), full PDF/DOCX text extraction with page citations, and sandboxed API probes.
3. **Authenticated RBAC & SSO**: Server-enforced roles, session management, and tamper-evident remote audit storage.
4. **Automated Test Suite**: Unit and integration tests covering scoring gates, claim intelligence, C2PA container parsing, audit chain integrity, and API validation.
