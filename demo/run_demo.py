#!/usr/bin/env python3
"""
Non-interactive demo: score the three sample claims and print results.
"""

import sys
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from vendorproof.models import VendorClaim, EvidenceArtifact, EvidenceStatus
from vendorproof.scoring import score_claim
from vendorproof.report import render_markdown_report


def main():
    samples_path = Path(__file__).parent / "sample_claims.json"
    data = json.loads(samples_path.read_text())

    print("=" * 72)
    print("VENDORPROOF AI · Cloud Dynasty — Demo Run")
    print("Beyond Boundaries. Beyond Time.")
    print("=" * 72)

    for i, s in enumerate(data["samples"], 1):
        evidence = [
            EvidenceArtifact(
                evidence_type=et,
                title=et,
                status=EvidenceStatus.PROVIDED,
                technical_score=0.72,
            )
            for et in s.get("evidence_types_provided", [])
        ]
        claim = VendorClaim(
            vendor_name=s["vendor_name"],
            product_or_service=s["product_or_service"],
            claim_category=s["claim_category"],
            claim_statement=s["claim_statement"],
            claimed_mechanisms=s.get("claimed_mechanisms", []),
            evidence=evidence,
        )
        score = score_claim(claim)

        print(f"\n[{i}] {claim.vendor_name} — {claim.product_or_service}")
        print(f"    Category : {claim.claim_category}")
        print(f"    Score    : {score.overall_score} / 100")
        print(f"    Band     : {score.decision_band}")
        print(f"    Coverage : {score.evidence_coverage*100:.0f}%")
        print(f"    Mechanisms: {', '.join(claim.claimed_mechanisms) or '—'}")
        if score.technical_feasibility_notes:
            print("    Notes    :")
            for n in score.technical_feasibility_notes[:2]:
                print(f"      • {n[:100]}...")

        # Write one sample report
        if i == 1:
            md = render_markdown_report(claim, score)
            out = ROOT / "demo" / "sample_report.md"
            out.write_text(md)
            print(f"    Report   : written to {out}")

    print("\n" + "=" * 72)
    print("Demo complete. All core scoring paths exercised.")
    print("=" * 72)


if __name__ == "__main__":
    main()