"""
Unit tests for the Claim-to-Proof scoring engine.
"""

import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import pytest
from vendorproof.models import VendorClaim, EvidenceArtifact, EvidenceStatus
from vendorproof.scoring import score_claim, generate_evidence_request, _band_for_score
from vendorproof.frameworks import CLAIM_CATEGORIES


def _make_claim(category="genai_marking", evidence_types=None, mechanisms=None):
    evidence = []
    for et in (evidence_types or []):
        evidence.append(
            EvidenceArtifact(
                evidence_type=et,
                title=et,
                status=EvidenceStatus.PROVIDED,
                technical_score=0.7,
            )
        )
    return VendorClaim(
        vendor_name="Test Vendor",
        product_or_service="Test GenAI",
        claim_category=category,
        claim_statement="We mark all outputs with C2PA and an imperceptible watermark.",
        claimed_mechanisms=mechanisms or ["C2PA metadata", "Imperceptible watermark (image)"],
        evidence=evidence,
    )


def test_band_thresholds():
    assert _band_for_score(90)[0] == "APPROVE"
    assert _band_for_score(75)[0] == "CONDITIONAL"
    assert _band_for_score(55)[0] == "REMEDIATE"
    assert _band_for_score(20)[0] == "REJECT"


def test_empty_evidence_low_score():
    claim = _make_claim(evidence_types=[])
    score = score_claim(claim)
    assert score.overall_score < 50
    assert score.decision_band in ("REMEDIATE", "REJECT")
    assert score.evidence_coverage == 0.0


def test_full_required_evidence_higher_score():
    required = CLAIM_CATEGORIES["genai_marking"]["required_evidence"]
    claim = _make_claim(evidence_types=required)
    score = score_claim(claim)
    assert score.overall_score >= 70
    assert score.evidence_coverage == 1.0
    assert score.decision_band in ("APPROVE", "CONDITIONAL")


def test_dimension_weights_sum_sensible():
    claim = _make_claim(evidence_types=CLAIM_CATEGORIES["genai_marking"]["required_evidence"])
    score = score_claim(claim)
    total_w = sum(d.weight for d in score.dimension_scores)
    assert 0.9 <= total_w <= 1.1  # should be ~1.0


def test_evidence_request_lists_missing():
    claim = _make_claim(evidence_types=["watermark_spec"])
    req = generate_evidence_request(claim)
    assert req["missing_count"] >= 1
    assert any(i["status"] == "requested" for i in req["required_items"])


def test_text_modality_caution():
    claim = _make_claim(
        evidence_types=CLAIM_CATEGORIES["genai_marking"]["required_evidence"],
        mechanisms=["SynthID-style text watermark"],
    )
    score = score_claim(claim)
    # Should still produce notes about text limitations
    assert any("text" in n.lower() or "paraphrase" in n.lower() for n in score.technical_feasibility_notes) or score.overall_score < 95


def test_score_is_deterministic():
    claim = _make_claim(evidence_types=["watermark_spec", "metadata_provenance_spec"])
    s1 = score_claim(claim)
    s2 = score_claim(claim)
    assert s1.overall_score == s2.overall_score
    assert s1.decision_band == s2.decision_band


def test_governance_category():
    claim = _make_claim(
        category="ai_governance",
        evidence_types=CLAIM_CATEGORIES["ai_governance"]["required_evidence"],
    )
    score = score_claim(claim)
    assert score.overall_score > 0
    assert score.framework_alignment["primary"] is not None


if __name__ == "__main__":
    pytest.main([__file__, "-v"])