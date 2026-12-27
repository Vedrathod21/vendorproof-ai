"""
VENDORPROOF AI — Interactive Demo
Cloud Dynasty visual system.
"""

import sys
from pathlib import Path

# Ensure src is importable
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import streamlit as st
from vendorproof.models import VendorClaim, EvidenceArtifact, EvidenceStatus
from vendorproof.scoring import score_claim, generate_evidence_request
from vendorproof.frameworks import CLAIM_CATEGORIES, get_evidence_catalog
from vendorproof.validation import validate_artifact, simulate_watermark_detectability
from vendorproof.report import render_markdown_report, render_html_report

st.set_page_config(
    page_title="VENDORPROOF AI · Cloud Dynasty",
    page_icon="∞",
    layout="wide",
    initial_sidebar_state="expanded",
)

# Cloud Dynasty styling
st.markdown(
    """
    <style>
    @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600&family=Manrope:wght@300;400;500;600&family=Instrument+Serif&display=swap');
    .stApp { background-color: #030509; color: #F4F3EF; }
    h1, h2, h3 { font-family: 'Cormorant Garamond', serif !important; color: #C8A96B !important; }
    .stMarkdown, .stText, label { font-family: 'Manrope', sans-serif !important; }
    div[data-testid="stMetricValue"] { font-family: 'Instrument Serif', serif !important; color: #C8A96B !important; }
    .stButton>button {
        background: linear-gradient(90deg, #315D91, #6550A0);
        color: #F4F3EF;
        border: 1px solid #AAB7C8;
        border-radius: 14px;
        font-family: 'Manrope', sans-serif;
    }
    section[data-testid="stSidebar"] { background-color: #080F1D; }
    </style>
    """,
    unsafe_allow_html=True,
)

st.title("VENDORPROOF AI")
st.caption("Cloud Dynasty · Beyond Boundaries. Beyond Time.  ·  Claim-to-Proof Scoring for Vendor AI Compliance")

with st.sidebar:
    st.header("∞ Cloud Dynasty")
    st.markdown(
        """
        **Celestial Sovereignty Palette**  
        Infinite Black · Midnight Navy · Dynasty Gold · Platinum
        """
    )
    st.divider()
    st.markdown("**Frameworks**")
    st.markdown("- EU AI Act Art. 50  \n- NIST AI RMF 1.0  \n- ISO/IEC 42001:2023")
    st.divider()
    st.markdown(
        "*This demo produces decision-support scores only. "
        "It is not a conformity assessment or legal advice.*"
    )

# --- Input form ---
st.subheader("1 · Register Vendor Claim")

col1, col2 = st.columns(2)
with col1:
    vendor_name = st.text_input("Vendor name", value="NovaSynth Labs")
    product = st.text_input("Product / Service", value="NovaGen Studio (genAI image + text)")
with col2:
    category = st.selectbox(
        "Claim category",
        options=list(CLAIM_CATEGORIES.keys()),
        format_func=lambda k: CLAIM_CATEGORIES[k]["title"],
        index=0,
    )
    mechanisms = st.multiselect(
        "Claimed marking / transparency mechanisms",
        options=["C2PA metadata", "Imperceptible watermark (image)", "SynthID-style text watermark",
                 "Visible label / disclosure", "Detection API", "Human review process", "Other"],
        default=["C2PA metadata", "Imperceptible watermark (image)"],
    )

claim_statement = st.text_area(
    "Claim statement",
    value=(
        "All synthetic image and video outputs are marked with C2PA Content Credentials "
        "and an imperceptible watermark designed to survive common transformations. "
        "A free detection endpoint is provided. Text outputs carry a machine-readable header "
        "and optional statistical watermark where technically feasible."
    ),
    height=120,
)

# --- Evidence section ---
st.subheader("2 · Attach Evidence Artifacts")

catalog = get_evidence_catalog()
required = CLAIM_CATEGORIES[category].get("required_evidence", [])

st.markdown(f"**Required evidence types for this category:** `{', '.join(required)}`")

evidence_list = []
for etype in required:
    info = catalog.get(etype, {})
    with st.expander(f"{info.get('name', etype)} (`{etype}`)", expanded=False):
        st.caption(info.get("description", ""))
        uploaded = st.file_uploader(f"Upload for {etype}", type=None, key=f"up_{etype}")
        title = st.text_input(f"Title / label", value=info.get("name", etype), key=f"title_{etype}")
        if uploaded is not None:
            content = uploaded.read()
            status, tech_score, notes = validate_artifact(
                etype, filename=uploaded.name, content=content, claimed_mechanisms=mechanisms
            )
            st.write(f"Validation status: **{status.value}** · technical signal: {tech_score:.2f}")
            for n in notes:
                st.caption(f"• {n}")
            evidence_list.append(
                EvidenceArtifact(
                    evidence_type=etype,
                    title=title,
                    filename=uploaded.name,
                    content_hash=None,
                    status=status,
                    technical_score=tech_score,
                    reviewer_notes="; ".join(notes),
                )
            )
        else:
            # Allow "mark as provided without file" for demo convenience
            mark = st.checkbox(f"Mark as provided (no file – demo only)", key=f"mark_{etype}")
            if mark:
                evidence_list.append(
                    EvidenceArtifact(
                        evidence_type=etype,
                        title=title,
                        status=EvidenceStatus.PROVIDED,
                        technical_score=0.45,
                        reviewer_notes="Demo placeholder – no binary artifact supplied.",
                    )
                )

# --- Score ---
st.subheader("3 · Score Claim")

if st.button("Run Claim-to-Proof Scoring", type="primary"):
    claim = VendorClaim(
        vendor_name=vendor_name,
        product_or_service=product,
        claim_category=category,
        claim_statement=claim_statement,
        claimed_mechanisms=mechanisms,
        evidence=evidence_list,
        status="submitted",
    )
    score = score_claim(claim)
    detect_note = simulate_watermark_detectability(claim_statement, mechanisms)

    st.success(f"Score computed: **{score.overall_score} / 100** → **{score.decision_band}**")

    m1, m2, m3 = st.columns(3)
    m1.metric("Overall Score", f"{score.overall_score}")
    m2.metric("Decision Band", score.decision_band)
    m3.metric("Evidence Coverage", f"{score.evidence_coverage*100:.0f}%")

    st.markdown("#### Dimension breakdown")
    for d in score.dimension_scores:
        st.write(f"**{d.dimension}** (w={d.weight:.2f}) → raw {d.raw_score:.2f} · weighted {d.weighted_score:.3f}")
        st.caption(d.rationale)
        if d.missing_items:
            st.warning(f"Missing: {', '.join(d.missing_items)}")

    if score.technical_feasibility_notes:
        st.markdown("#### Technical feasibility notes")
        for n in score.technical_feasibility_notes:
            st.info(n)

    st.markdown("#### Public-research detectability caution")
    st.warning(detect_note["public_research_note"])
    st.caption(detect_note["recommendation"])

    st.markdown("#### Recommendations")
    for r in score.recommendations:
        st.write(f"• {r}")

    # Reports
    md = render_markdown_report(claim, score)
    html = render_html_report(claim, score)

    st.download_button("Download Markdown Report", md, file_name="vendorproof_report.md", mime="text/markdown")
    st.download_button("Download HTML Report (Cloud Dynasty styled)", html, file_name="vendorproof_report.html", mime="text/html")

    # Evidence request package
    req = generate_evidence_request(claim)
    st.markdown("#### Evidence Request Package (for vendor follow-up)")
    st.json(req)

else:
    st.info("Configure the claim and evidence above, then click **Run Claim-to-Proof Scoring**.")

st.divider()
st.caption("VENDORPROOF AI · Cloud Dynasty · Decision-support only · Not legal advice or certification")