# VENDORPROOF AI — Future Roadmap

**Cloud Dynasty · Beyond Boundaries. Beyond Time.**

This file separates **what is already implemented and verified** in the workspace today from **pending capabilities that require hosted infrastructure, external APIs, or PKI trust lists**.

---

## Completed & Verified Today

- **Enterprise Dashboard 2.0**: Live KPIs, decision-band distribution, framework breakdown, mandatory gate alerts, upcoming deadlines, and recent audit activity derived from live state.
- **Claim-to-Proof Scoring Engine & Mandatory Decision Gates**: Excludes rejected/expired artifacts from coverage and caps aggregate scores when mandatory gates fail (`GATE_REJECTED_REQUIRED_EVIDENCE`, `GATE_MISSING_ROBUSTNESS_PROOF`, `GATE_UNVERIFIED_ABSOLUTE_CLAIM`).
- **Claim Intelligence Engine**: Rule-based detection of absolute claims, ambiguous terminology, text-watermark feasibility concerns, and traceable vendor follow-up questions.
- **Vendor Registry & Side-by-Side Comparison**: Filter/search saved reviews and compare up to 3 vendors across scores, bands, gate flags, evidence health, and scoring dimensions.
- **Automated Vendor Questionnaires**: Dynamically generated from missing/expired/rejected evidence, claim flags, active gates, and targeted frameworks, with persistent local response tracking and Markdown/JSON exports.
- **Remediation Tracker**: Deduplicated gap analysis with severity, status, owner, and deadline workflows.
- **Global Search (`⌘K` / `Ctrl+K`)**: Cross-workspace search across vendors, claims, evidence filenames/SHA-256 hashes, remediation tasks, and framework mappings.
- **Structural Binary & Metadata Inspector**: Real magic-byte format detection, extension-mismatch alerts, PNG `caBX` / JPEG `APP11` / JUMBF box offsets, PDF Info-dictionary metadata extraction, embedded XMP detection, and JSON manifest parsing.
- **Portable SHA-256 Workspace Backup & Restore**: One-click full workspace export and checksum-verified import across browsers (covers registry, remediation tasks, audit trail, questionnaire responses, and local profile).
- **Append-Only SHA-256 Hash-Chained Audit Trail**: Live integrity verification, filtering, search, and JSON/CSV export attributed to the local workspace profile.
- **Native Binary PDF & DOCX Reporting**:
  - On-demand per-claim and Master Portfolio PDF/DOCX exports in the browser.
  - Pre-generated deliverables on disk via `npm run generate:reports`:
    - `docs/deliverables/vendorproof_master_portfolio.pdf`
    - `docs/deliverables/vendorproof_master_portfolio.docx`
- **Server-Side AI Compliance Copilot**: Express proxy (`POST /api/copilot/analyze`) using Gemini Interactions API with rate limiting, length bounds, prompt-injection delimiters, and zero client API-key exposure (activates once `GEMINI_API_KEY` is configured in **Settings > Secrets**).
- **Automated Unit Test Suite (`npm test`)**: Verifies scoring gates, claim intelligence, binary/metadata inspection, attack-term validation, questionnaire generation, workspace backup tamper rejection, and audit-chain integrity.

---

## Pending Capabilities (Require Hosted Infrastructure, PKI, or External APIs)

### 1. Hosted Multi-Tenant Database & Object Storage
- **Current state**: Browser `localStorage` with portable SHA-256-checksummed JSON backup/restore.
- **Target state**:
  - Managed relational or document database with tenant (`org_id`) isolation and migrations.
  - Encrypted binary object storage (e.g., S3/GCS) for large PDF/DOCX/image/video evidence files and version history.
  - Server-side full-text document extraction with page-number citations for PDF, DOCX, and XLSX uploads.
  - Immutable, server-signed audit event storage for regulatory retention compliance.

### 2. Cloud Authentication, SSO & Enforced RBAC
- **Current state**: Local workspace profile (organization, reviewer name, role perspective) for audit-log attribution only.
- **Target state**:
  - OIDC / SAML SSO and MFA authentication.
  - Server-enforced RBAC roles (`Super Admin`, `Organization Admin`, `Compliance Manager`, `Technical Reviewer`, `Auditor`, `Vendor Portal User`, `Read-Only User`).
  - Dedicated isolated vendor submission portal for responding to evidence requests and questionnaires.

### 3. Cryptographic C2PA / Content Credentials Trust Validation
- **Current state**: Structural byte/box inspection (`caBX`, `APP11`, `jumb`, `c2pa`, `c2cs`), PDF Info metadata, XMP detection, and JSON manifest schema parsing. Cryptographic trust status is explicitly marked **NOT AVAILABLE**.
- **Target state**:
  - Integrate maintained C2PA validator SDK (`c2pa-node` / `c2pa-rs`) on the server.
  - Validate COSE signatures, X.509 certificate chains, revocation status (OCSP/CRL), and official C2PA trust-list membership.
  - Extract and validate full assertion graphs and ingredient manifests across image, video, and audio assets.

### 4. Live Watermark Detection & Third-Party API Probes
- **Current state**: **NOT AVAILABLE** (heuristic keyword checks and reference scenarios are clearly labeled).
- **Target state**:
  - Optional server-side integrations with vendor-provided or standardized watermark detection APIs (e.g., SynthID / Content Credentials detectors) with confidence calibration and statistical error bounds.
  - Sandboxed endpoint validation (SSRF-protected) to verify live vendor detection API SLAs, schemas, and response latency.

### 5. Workflow Automation, Scheduling & External Notifications
- **Current state**: Manual deadline tracking and alerts rendered inside the Dashboard and Remediation Tracker.
- **Target state**:
  - Background job queue for scheduled reassessments, evidence-expiration reminders, and remediation escalations.
  - Configurable email/Slack/webhook notification connectors with admin opt-in.

### 6. Live AI Copilot Activation & Extended Controls
- **Current state**: Implemented server-side at `POST /api/copilot/analyze` with rate limiting and `<untrusted_vendor_data>` prompt-injection isolation; currently returns HTTP `503` until a key is set.
- **Target state**:
  - Set `GEMINI_API_KEY` in **Settings > Secrets** to enable live responses.
  - Add per-organization token budgets, structured JSON response validation, prompt versioning, and citation linking to uploaded evidence pages once server-side document storage is live.

### 7. Expanded Automated Testing & CI
- **Current state**: Unit test suite (`npm test`) covering core libraries.
- **Target state**:
  - End-to-end browser workflow tests (Playwright).
  - Express API integration tests (including rate-limit and SSRF/security regression tests).
  - CI pipeline running `npm run lint`, `npm test`, `npm run build`, and dependency auditing on every pull request.
