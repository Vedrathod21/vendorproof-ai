# VENDORPROOF AI

**Cloud Dynasty** · Beyond Boundaries. Beyond Time.

> Claim-to-Proof scoring, evidence requests and artifact validation for vendor AI compliance claims — especially EU AI Act Article 50 transparency / genAI marking obligations, cross-walked with NIST AI RMF and ISO/IEC 42001.

---

## Problem

Buyers struggle to verify vendor AI compliance claims (EU AI Act, NIST AI RMF, ISO 42001). Reviews are manual, repetitive and hard to evidence. GenAI transparency obligations (machine-readable marking, detectability, deepfake labelling) are particularly contested because technical feasibility and durability of watermarks remain imperfect.

VENDORPROOF AI operationalises **claim → required evidence → artifact validation signals → transparent weighted score → decision band**.

## Features (MVP)

- Claim registration by category (genAI marking, interaction disclosure, deepfake labelling, AI governance, third-party risk)
- Evidence request packages mapped to EU AI Act Art. 50, NIST AI RMF and ISO 42001
- Lightweight artifact validation heuristics (filename/content signals, simulated C2PA keywords, robustness-term detection)
- Claim-to-Proof scoring engine with dimension weights, missing-item lists and decision bands:
  - **85–100** APPROVE
  - **70–84** CONDITIONAL
  - **50–69** REMEDIATE
  - **<50** REJECT
- Markdown + Cloud Dynasty–styled HTML report generation
- Interactive Streamlit demo
- Unit tests

## Brand

Built on the **Cloud Dynasty** architecture:

- Infinite Black `#030509` · Midnight Navy `#080F1D`
- Dynasty Gold `#C8A96B` · Platinum `#AAB7C8` · Cosmic Blue / Nebula Violet accents
- Typography direction: Cormorant Garamond / Instrument Serif / Manrope

Tagline: *Beyond Boundaries. Beyond Time.*

## Quick Start

```bash
cd vendorproof_ai
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Run tests
PYTHONPATH=src pytest tests/ -v

# Launch demo UI
PYTHONPATH=src streamlit run app/streamlit_app.py
```

## Project Layout

```
vendorproof_ai/
├── src/vendorproof/     # Core library
│   ├── frameworks.py    # EU AI Act / NIST / ISO mappings + evidence catalog
│   ├── models.py        # Pydantic models
│   ├── scoring.py       # Claim-to-Proof engine
│   ├── validation.py    # Artifact heuristics
│   └── report.py        # MD + HTML reports
├── app/streamlit_app.py # Interactive demo
├── tests/               # pytest suite
├── demo/                # Sample claims
└── docs/                # Generated documentation
```

## Scoring Philosophy

Scores are **decision-support**, not certificates. The engine:

1. Checks presence of required evidence types for the claim category.
2. Applies technical-depth, robustness, interoperability and independent-validation dimensions for genAI marking claims.
3. Injects public-research caution notes for text watermarking (paraphrase / translation residual risk).
4. Emits clear missing-item lists and remediation recommendations.

Always treat residual technical limitations honestly — especially for text modality.

## Disclaimer

This software produces evidence-based decision-support outputs only.  
It does **not** constitute legal advice, formal certification, notified-body conformity assessment, or an official interpretation of the EU AI Act, NIST AI RMF or ISO/IEC 42001.  
Independent professional and legal review is required before procurement or deployment decisions.

## License

Proprietary demonstration package for Cloud Dynasty / evaluation use.
"""