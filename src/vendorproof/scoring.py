"""
Claim-to-Proof scoring engine.

Produces a transparent, weighted score from 0–100 together with
decision bands, missing evidence and framework alignment notes.
"""

from __future__ import annotations
from typing import Dict, List, Optional, Tuple
from .models import (
    VendorClaim,
    EvidenceArtifact,
    ClaimScore,
    DimensionScore,
    EvidenceStatus,
)
from .frameworks import CLAIM_CATEGORIES, get_evidence_catalog, EU_AI_ACT_ART50


# Decision bands (inspired by practical vendor scoring practice)
DECISION_BANDS = [
    (85.0, "APPROVE", "Strong evidence coverage and technical depth. Suitable for approval with periodic re-verification."),
    (70.0, "CONDITIONAL", "Acceptable with compensating controls, scoped data tiers or time-bound remediation."),
    (50.0, "REMEDIATE", "Material gaps. Remediation required before production use."),
    (0.0, "REJECT", "Insufficient or non-credible evidence. Do not proceed without major additional proof."),
]


def _band_for_score(score: float) -> Tuple[str, str]:
    for threshold, band, desc in DECISION_BANDS:
        if score >= threshold:
            return band, desc
    return "REJECT", DECISION_BANDS[-1][2]


def _score_presence(claim: VendorClaim, required: List[str]) -> Tuple[float, List[str], str]:
    present_types = {e.evidence_type for e in claim.evidence if e.status in (EvidenceStatus.PROVIDED, EvidenceStatus.VERIFIED, EvidenceStatus.PARTIAL)}
    missing = [t for t in required if t not in present_types]
    coverage = 1.0 - (len(missing) / max(len(required), 1))
    rationale = f"{len(required) - len(missing)}/{len(required)} required evidence types present."
    return coverage, missing, rationale


def _score_technical_depth(claim: VendorClaim, category: str) -> Tuple[float, str]:
    """Heuristic depth score based on presence of high-value artifacts and claimed mechanisms."""
    high_value = {"watermark_spec", "metadata_provenance_spec", "robustness_test_report", "detection_api_or_tool"}
    present = {e.evidence_type for e in claim.evidence}
    depth_hits = len(present & high_value)
    mechanism_bonus = min(len(claim.claimed_mechanisms) * 0.08, 0.25)

    base = min(depth_hits / 3.0, 1.0) * 0.75 + mechanism_bonus
    # Cap and add small credit for any partial technical notes
    for e in claim.evidence:
        if e.technical_score is not None:
            base = max(base, (base + e.technical_score) / 2)

    base = min(base, 1.0)
    rationale = (
        f"High-value technical artifacts present: {depth_hits}. "
        f"Claimed mechanisms: {', '.join(claim.claimed_mechanisms) or 'none stated'}."
    )
    return base, rationale


def _score_robustness(claim: VendorClaim) -> Tuple[float, str, List[str]]:
    robustness_types = {"robustness_test_report", "technical_feasibility_assessment"}
    present = {e.evidence_type for e in claim.evidence}
    notes: List[str] = []

    if "robustness_test_report" in present:
        score = 0.85
        notes.append("Robustness test report supplied. Review for coverage of compression, cropping, paraphrasing and known attacks.")
    elif "technical_feasibility_assessment" in present:
        score = 0.55
        notes.append("Feasibility assessment present but full empirical robustness report missing.")
    else:
        score = 0.15
        notes.append("No robustness or feasibility evidence. Critical gap for Art 50.2 'robust' requirement.")

    # Text-specific caution
    if any("text" in m.lower() for m in claim.claimed_mechanisms) or "text" in claim.claim_statement.lower():
        notes.append(
            "Text watermarking remains technically contested (paraphrase/translation attacks). "
            "Score reflects residual uncertainty even with vendor claims."
        )
        score *= 0.85

    return score, "Empirical robustness evidence evaluated against known limitations of genAI marking.", notes


def _score_interoperability(claim: VendorClaim) -> Tuple[float, str]:
    present = {e.evidence_type for e in claim.evidence}
    mechanisms = [m.lower() for m in claim.claimed_mechanisms]
    score = 0.2
    if "metadata_provenance_spec" in present or any("c2pa" in m for m in mechanisms):
        score += 0.4
    if "interoperability_statement" in present:
        score += 0.3
    if "detection_api_or_tool" in present:
        score += 0.1
    score = min(score, 1.0)
    rationale = "Interoperability assessed via C2PA/metadata presence, explicit statements and detection tooling."
    return score, rationale


def _score_independent_validation(claim: VendorClaim) -> Tuple[float, str]:
    """Credit for third-party or formal validation signals."""
    present = {e.evidence_type for e in claim.evidence}
    score = 0.1
    for e in claim.evidence:
        if e.status == EvidenceStatus.VERIFIED:
            score = max(score, 0.7)
        if "audit" in (e.title or "").lower() or "independent" in (e.description or "").lower():
            score = max(score, 0.6)
        if e.metadata.get("independent_lab"):
            score = max(score, 0.8)
    rationale = "Independent verification signals (verified status, independent lab, formal audit) evaluated."
    return min(score, 1.0), rationale


def score_claim(claim: VendorClaim) -> ClaimScore:
    """
    Main entry point: produce a ClaimScore for a VendorClaim.
    """
    cat = CLAIM_CATEGORIES.get(claim.claim_category)
    if not cat:
        # Fallback generic scoring
        required = []
        weights = {"presence": 1.0}
    else:
        required = cat.get("required_evidence", [])
        weights = cat.get("scoring_weights", {"presence": 1.0})

    dimensions: List[DimensionScore] = []
    tech_notes: List[str] = []
    recommendations: List[str] = []

    # 1. Presence / coverage
    if "presence" in weights:
        cov, missing, rat = _score_presence(claim, required)
        dimensions.append(
            DimensionScore(
                dimension="presence",
                weight=weights["presence"],
                raw_score=cov,
                weighted_score=cov * weights["presence"],
                rationale=rat,
                missing_items=missing,
            )
        )
        if missing:
            recommendations.append(f"Request the following missing evidence: {', '.join(missing)}.")

    # 2. Technical depth (genAI marking focused)
    if "technical_depth" in weights:
        raw, rat = _score_technical_depth(claim, claim.claim_category)
        dimensions.append(
            DimensionScore(
                dimension="technical_depth",
                weight=weights["technical_depth"],
                raw_score=raw,
                weighted_score=raw * weights["technical_depth"],
                rationale=rat,
            )
        )
        if raw < 0.5:
            recommendations.append("Strengthen technical specification of marking methods and detection capability.")

    # 3. Robustness
    if "robustness_evidence" in weights:
        raw, rat, notes = _score_robustness(claim)
        tech_notes.extend(notes)
        dimensions.append(
            DimensionScore(
                dimension="robustness_evidence",
                weight=weights["robustness_evidence"],
                raw_score=raw,
                weighted_score=raw * weights["robustness_evidence"],
                rationale=rat,
            )
        )
        if raw < 0.6:
            recommendations.append(
                "Provide empirical robustness test results covering compression, cropping, paraphrasing and known removal attacks. State residual limitations clearly."
            )

    # 4. Interoperability
    if "interoperability" in weights:
        raw, rat = _score_interoperability(claim)
        dimensions.append(
            DimensionScore(
                dimension="interoperability",
                weight=weights["interoperability"],
                raw_score=raw,
                weighted_score=raw * weights["interoperability"],
                rationale=rat,
            )
        )

    # 5. Independent validation
    if "independent_validation" in weights:
        raw, rat = _score_independent_validation(claim)
        dimensions.append(
            DimensionScore(
                dimension="independent_validation",
                weight=weights["independent_validation"],
                raw_score=raw,
                weighted_score=raw * weights["independent_validation"],
                rationale=rat,
            )
        )
        if raw < 0.4:
            recommendations.append("Seek independent laboratory or third-party validation of marking/detection claims where feasible.")

    # Additional category-specific dimensions (simplified for other categories)
    for dim_key in ["clarity", "consistency", "user_testing", "visibility", "process",
                    "exceptions_handling", "scope_clarity", "currency", "third_party_coverage",
                    "completeness", "contractual_binding", "monitoring"]:
        if dim_key in weights:
            # Generic presence-based heuristic for non-genAI categories
            cov, missing, _ = _score_presence(claim, required)
            raw = cov * 0.9  # slightly discount pure presence
            dimensions.append(
                DimensionScore(
                    dimension=dim_key,
                    weight=weights[dim_key],
                    raw_score=raw,
                    weighted_score=raw * weights[dim_key],
                    rationale=f"Heuristic score for {dim_key} based on evidence coverage.",
                    missing_items=missing,
                )
            )

    # Aggregate
    total_weight = sum(d.weight for d in dimensions) or 1.0
    overall_0_1 = sum(d.weighted_score for d in dimensions) / total_weight
    overall_score = round(overall_0_1 * 100, 1)

    band, band_desc = _band_for_score(overall_score)
    recommendations.append(band_desc)

    # Evidence coverage metric
    evidence_coverage = 0.0
    if required:
        present = {e.evidence_type for e in claim.evidence}
        evidence_coverage = len(present & set(required)) / len(required)

    # Framework alignment summary
    framework_alignment = {
        "primary": cat.get("primary_framework") if cat else None,
        "eu_ai_act_art50": [c for c in (cat.get("art50_codes") or [])],
        "decision_band": band,
    }

    return ClaimScore(
        claim_id=claim.id,
        overall_score=overall_score,
        decision_band=band,
        dimension_scores=dimensions,
        evidence_coverage=round(evidence_coverage, 3),
        technical_feasibility_notes=tech_notes,
        recommendations=recommendations,
        framework_alignment=framework_alignment,
    )


def generate_evidence_request(claim: VendorClaim) -> Dict:
    """Produce a structured evidence request package for a claim."""
    cat = CLAIM_CATEGORIES.get(claim.claim_category, {})
    required = cat.get("required_evidence", [])
    catalog = get_evidence_catalog()

    present = {e.evidence_type for e in claim.evidence}
    missing = [t for t in required if t not in present]

    items = []
    for t in required:
        info = catalog.get(t, {"name": t, "description": "", "preferred_formats": []})
        items.append({
            "evidence_type": t,
            "name": info.get("name"),
            "description": info.get("description"),
            "preferred_formats": info.get("preferred_formats", []),
            "status": "provided" if t in present else "requested",
        })

    return {
        "claim_id": claim.id,
        "vendor": claim.vendor_name,
        "product": claim.product_or_service,
        "claim_category": claim.claim_category,
        "claim_statement": claim.claim_statement,
        "required_items": items,
        "missing_count": len(missing),
        "instructions": (
            "Please upload the artifacts listed as 'requested'. "
            "For marking claims, prioritise: (1) technical specification of the marking method, "
            "(2) provenance metadata approach (e.g. C2PA), (3) detection capability, "
            "(4) empirical robustness test report that states limitations. "
            "All claims are evaluated against EU AI Act Article 50, NIST AI RMF and ISO/IEC 42001 expectations."
        ),
    }