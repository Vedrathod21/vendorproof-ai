# Changelog — VENDORPROOF AI (Cloud Dynasty)

## Release — Node.js / React Enterprise Workbench Evolution

### Added
- **Compliance Knowledge Graph & What-If Simulation Lab** (`GraphSimView.tsx`, `knowledgeGraph.ts`, `simulation.ts`): Interactive 3-column SVG graph with Mermaid `.mmd` export and counterfactual scenario testing powered by the real `scoreClaim()` engine.
- **Automated Vendor Questionnaires** (`questionnaire.ts`, `EvidenceRequestsView.tsx`): Dynamic mandatory/optional questions derived from evidence gaps, claim flags, active gates, and frameworks, with persistent local response tracking and Markdown/JSON export.
- **Side-by-Side Vendor Comparison** (`RegistryView.tsx`): Compare up to 3 saved vendor reviews across score, decision band, gates, evidence health, and scoring dimensions.
- **Global Workspace Search (`⌘K` / `Ctrl+K`)** (`GlobalSearchModal.tsx`): Search across vendors, claims, evidence filenames/SHA-256 hashes, remediation tasks, and frameworks.
- **Portable SHA-256 Workspace Backup & Restore** (`workspaceBackup.ts`, `Sidebar.tsx`): Checksum-verified JSON snapshot export/import across browsers.
- **PDF Info-Dictionary & XMP Metadata Extraction** (`c2paInspector.ts`, `ArtifactValidatorView.tsx`).
- **Native Binary PDF & DOCX Reporting** (`exportReports.ts`, `masterReport.ts`, `scripts/generate_deliverables.ts`): On-demand browser exports and disk deliverables in `docs/deliverables/`.
- **Server-Side AI Compliance Copilot** (`server.ts`, `CopilotView.tsx`): Rate-limited Express endpoint using Gemini Interactions API with prompt-injection delimiters.
- **Local Workspace Profile** (`workspace.ts`, `Sidebar.tsx`): Reviewer attribution in the hash-chained audit trail (explicitly labeled local-only).
- **Automated Unit Tests** (`tests/vendorproof.test.ts`): Covers scoring gates, claim intelligence, binary/metadata inspection, validation heuristics, questionnaires, backup tamper rejection, knowledge graph generation, simulation deltas, and audit-chain integrity.
- **Roadmap & Docs**: `futureroadmap.md`, `docs/ARCHITECTURE.md`, updated `README.md`, and `CHANGELOG.md`.

### Fixed
- Excluded rejected and expired artifacts from `evidence_coverage` scoring calculations.
- Added mandatory decision gates preventing high aggregate scores from overriding critical gaps.
- Normalized legacy `localStorage` review entries missing `gate_flags` / `uncapped_band` to prevent dashboard runtime errors.
- Serialized audit-log writes to eliminate race conditions during rapid updates.
