"""
Tests for artifact validation heuristics.
"""

import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from vendorproof.validation import (
    validate_artifact,
    compute_content_hash,
    simulate_c2pa_check,
    simulate_watermark_detectability,
)
from vendorproof.models import EvidenceStatus


def test_hash_stable():
    data = b"hello vendorproof"
    assert compute_content_hash(data) == compute_content_hash(data)
    assert len(compute_content_hash(data)) == 64


def test_missing_content():
    status, score, notes = validate_artifact("watermark_spec")
    assert status == EvidenceStatus.MISSING
    assert score == 0.0


def test_c2pa_signal():
    content = b'{"c2pa": true, "claim_generator": "test"}'
    result = simulate_c2pa_check(content)
    assert result["c2pa_signal_detected"] is True
    assert result["simulated"] is True


def test_robustness_report_bonus():
    content = b"This report evaluates paraphrase, crop, compress, resize and scrubbing attacks. Limitations remain."
    status, score, notes = validate_artifact(
        "robustness_test_report",
        filename="robustness_eval.pdf",
        content=content,
    )
    assert score > 0.5
    assert any("Attack-related" in n or "limitations" in n.lower() for n in notes)


def test_detectability_note_for_text():
    note = simulate_watermark_detectability(
        "We watermark all text outputs",
        ["SynthID-style text watermark"],
    )
    assert note["text_modality_flag"] is True
    assert "paraphrasing" in note["public_research_note"].lower()