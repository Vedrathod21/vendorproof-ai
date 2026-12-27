"""
Lightweight artifact validation helpers.

In production these would integrate with real C2PA parsers, watermark detectors,
file-type validators and cryptographic checks. Here we provide deterministic
heuristics suitable for demo and unit testing.
"""

from __future__ import annotations
import hashlib
import re
from typing import Any, Dict, List, Optional, Tuple
from .models import EvidenceArtifact, EvidenceStatus


def compute_content_hash(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def validate_artifact(
    evidence_type: str,
    filename: Optional[str] = None,
    content: Optional[bytes] = None,
    claimed_mechanisms: Optional[List[str]] = None,
) -> Tuple[EvidenceStatus, float, List[str]]:
    """
    Returns (status, technical_score 0-1, notes).
    Heuristic only – real systems would call specialised detectors.
    """
    notes: List[str] = []
    score = 0.5
    status = EvidenceStatus.PROVIDED

    if not filename and not content:
        return EvidenceStatus.MISSING, 0.0, ["No file or content supplied."]

    fname = (filename or "").lower()
    claimed = [m.lower() for m in (claimed_mechanisms or [])]

    # Basic file presence
    if content:
        score += 0.1
        notes.append(f"Content received ({len(content)} bytes). SHA-256 available for integrity.")

    # Type-specific heuristics
    if evidence_type == "metadata_provenance_spec":
        if any(x in fname for x in [".json", "c2pa", "manifest", "provenance"]):
            score += 0.25
            notes.append("Filename suggests provenance / C2PA related artifact.")
        if content and (b"c2pa" in content.lower() or b"claim" in content.lower() or b"assertion" in content.lower()):
            score += 0.2
            notes.append("Content contains C2PA-like keywords.")
        if any("c2pa" in m for m in claimed):
            score += 0.1

    elif evidence_type == "watermark_spec":
        if any(x in fname for x in ["watermark", "synthid", "marking", "spec"]):
            score += 0.2
        if content and any(k in content.lower() for k in [b"watermark", b"imperceptible", b"robust", b"detection"]):
            score += 0.2
            notes.append("Specification language consistent with watermarking claims.")

    elif evidence_type == "robustness_test_report":
        if any(x in fname for x in ["test", "report", "robust", "eval", "attack"]):
            score += 0.15
        if content:
            text = content.lower()
            attack_terms = [b"paraphrase", b"crop", b"compress", b"resize", b"screenshot", b"scrub", b"spoof"]
            hits = sum(1 for t in attack_terms if t in text)
            score += min(hits * 0.08, 0.35)
            notes.append(f"Attack-related terms detected: {hits}/7 categories.")
            if b"limitation" in text or b"residual" in text or b"weakened" in text:
                score += 0.1
                notes.append("Report acknowledges limitations – positive transparency signal.")

    elif evidence_type == "detection_api_or_tool":
        if any(x in fname for x in ["api", "detect", "tool", "openapi", "swagger"]):
            score += 0.2
        if content and (b"endpoint" in content.lower() or b"detect" in content.lower()):
            score += 0.15

    # Cap and status
    score = min(max(score, 0.0), 1.0)
    if score < 0.25:
        status = EvidenceStatus.PARTIAL
        notes.append("Low technical signal – treat as partial evidence.")
    elif score >= 0.75:
        notes.append("Strong internal consistency signals for this artifact type.")

    return status, round(score, 3), notes


def simulate_c2pa_check(content: bytes) -> Dict[str, Any]:
    """
    Simulated C2PA-style check. Real implementation would use a C2PA library.
    """
    has_signal = b"c2pa" in content.lower() or b"contentcredentials" in content.lower() or b"claim_generator" in content.lower()
    return {
        "simulated": True,
        "c2pa_signal_detected": has_signal,
        "note": "This is a heuristic simulation. Production systems must use a standards-compliant C2PA validator.",
    }


def simulate_watermark_detectability(claim_statement: str, mechanisms: List[str]) -> Dict[str, Any]:
    """
    Produce a cautious detectability assessment note based on public research limits.
    """
    text_related = any("text" in m.lower() for m in mechanisms) or "text" in claim_statement.lower()
    return {
        "simulated": True,
        "text_modality_flag": text_related,
        "public_research_note": (
            "Public research (incl. SynthID-Text and subsequent analyses) indicates that "
            "text watermarks can be weakened by paraphrasing, translation and certain scrubbing attacks. "
            "Image/video multi-layer approaches (metadata + imperceptible watermark) currently offer "
            "stronger practical robustness profiles, though no method is absolute."
        ),
        "recommendation": (
            "Require the vendor to publish residual risk and known attack success rates "
            "rather than absolute 'undetectable removal' claims."
        ),
    }