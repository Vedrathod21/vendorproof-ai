"""
Framework mappings for EU AI Act Art. 50, NIST AI RMF and ISO/IEC 42001.
Evidence requirements are derived from public guidance and Code of Practice materials.
"""

from typing import Dict, List, Any
from enum import Enum


class Framework(str, Enum):
    EU_AI_ACT = "EU_AI_ACT"
    NIST_AI_RMF = "NIST_AI_RMF"
    ISO_42001 = "ISO_42001"


# Core transparency / genAI obligations under Article 50
EU_AI_ACT_ART50 = {
    "id": "Art50",
    "title": "EU AI Act – Article 50 Transparency Obligations",
    "applicable_from": "2026-08-02",
    "transition_marking": "2026-12-02",  # for systems already on market
    "provider_obligations": [
        {
            "code": "50.1",
            "description": "Inform natural persons they are interacting with an AI system (unless obvious).",
            "evidence_types": ["ui_disclosure_design", "system_prompt_evidence", "user_testing_report"],
            "weight": 0.15,
        },
        {
            "code": "50.2",
            "description": "Mark synthetic audio/image/video/text outputs in machine-readable format; detectable as AI-generated or manipulated. Solutions must be effective, reliable, robust and interoperable as far as technically feasible.",
            "evidence_types": [
                "watermark_spec",
                "metadata_provenance_spec",  # e.g. C2PA
                "detection_api_or_tool",
                "robustness_test_report",
                "interoperability_statement",
                "technical_feasibility_assessment",
            ],
            "weight": 0.45,
            "notes": "Multi-layer preferred (metadata + imperceptible watermark). Text remains hardest; 'as far as technically feasible' applies.",
        },
        {
            "code": "50.4",
            "description": "Deployers: disclose deepfakes (image/audio/video) and certain AI-generated public-interest text.",
            "evidence_types": ["labelling_policy", "ui_label_examples", "human_review_process"],
            "weight": 0.25,
        },
        {
            "code": "50.5",
            "description": "Commission guidance / Code of Practice alignment on marking, detection and labelling.",
            "evidence_types": ["code_of_practice_commitment", "gap_analysis"],
            "weight": 0.15,
        },
    ],
}

NIST_AI_RMF_MAP = {
    "id": "NIST_AI_RMF_1.0",
    "title": "NIST AI Risk Management Framework 1.0",
    "functions": {
        "GOVERN": {
            "relevant": ["GOVERN 1.6", "GOVERN 2.1", "GOVERN 6.1", "GOVERN 6.2"],
            "evidence_focus": [
                "ai_system_inventory",
                "roles_accountability_matrix",
                "third_party_ai_policy",
                "supplier_responsibility_matrix",
            ],
        },
        "MAP": {
            "relevant": ["MAP 1.1", "MAP 4.1", "MAP 4.2"],
            "evidence_focus": [
                "context_of_use",
                "third_party_component_risk_map",
                "technology_legal_risk_assessment",
            ],
        },
        "MEASURE": {
            "relevant": ["MEASURE 2.5", "MEASURE 2.6"],
            "evidence_focus": [
                "evaluation_results",
                "robustness_tests",
                "transparency_metrics",
            ],
        },
        "MANAGE": {
            "relevant": ["MANAGE 3", "MANAGE 4.1"],
            "evidence_focus": [
                "monitoring_plan",
                "incident_response",
                "change_management",
            ],
        },
    },
}

ISO_42001_MAP = {
    "id": "ISO_IEC_42001_2023",
    "title": "ISO/IEC 42001:2023 AI Management System",
    "key_clauses": {
        "4": "Context of the organisation / AIMS scope",
        "5": "Leadership & AI policy",
        "6.1.2": "AI risk assessment",
        "6.1.4": "AI impact assessment",
        "7.2": "Competence",
        "8": "Operation / risk treatment",
        "9": "Performance evaluation / internal audit / management review",
        "10": "Improvement / nonconformity",
        "B.10": "Suppliers / third-party AI",
    },
    "evidence_focus": [
        "aims_scope_statement",
        "ai_policy",
        "risk_assessment_records",
        "impact_assessment",
        "competence_records",
        "supplier_controls",
        "internal_audit_report",
        "management_review_minutes",
    ],
}


# Claim categories that vendors commonly make
CLAIM_CATEGORIES = {
    "genai_marking": {
        "title": "Generative AI Output Marking & Detectability",
        "primary_framework": Framework.EU_AI_ACT,
        "art50_codes": ["50.2"],
        "required_evidence": [
            "watermark_spec",
            "metadata_provenance_spec",
            "detection_api_or_tool",
            "robustness_test_report",
        ],
        "scoring_weights": {
            "presence": 0.25,
            "technical_depth": 0.30,
            "robustness_evidence": 0.25,
            "interoperability": 0.10,
            "independent_validation": 0.10,
        },
    },
    "interaction_disclosure": {
        "title": "AI Interaction Disclosure (Art 50.1)",
        "primary_framework": Framework.EU_AI_ACT,
        "art50_codes": ["50.1"],
        "required_evidence": ["ui_disclosure_design", "system_prompt_evidence"],
        "scoring_weights": {
            "presence": 0.40,
            "clarity": 0.30,
            "consistency": 0.20,
            "user_testing": 0.10,
        },
    },
    "deepfake_labelling": {
        "title": "Deepfake & Public-Interest Text Labelling (Art 50.4)",
        "primary_framework": Framework.EU_AI_ACT,
        "art50_codes": ["50.4"],
        "required_evidence": ["labelling_policy", "ui_label_examples"],
        "scoring_weights": {
            "presence": 0.35,
            "visibility": 0.30,
            "process": 0.25,
            "exceptions_handling": 0.10,
        },
    },
    "ai_governance": {
        "title": "AI Governance & Management System",
        "primary_framework": Framework.ISO_42001,
        "required_evidence": [
            "ai_policy",
            "risk_assessment_records",
            "impact_assessment",
            "supplier_controls",
        ],
        "scoring_weights": {
            "presence": 0.30,
            "scope_clarity": 0.25,
            "currency": 0.20,
            "third_party_coverage": 0.25,
        },
    },
    "third_party_risk": {
        "title": "Third-Party / Vendor AI Risk Controls (NIST GOVERN 6 / MAP 4)",
        "primary_framework": Framework.NIST_AI_RMF,
        "required_evidence": [
            "supplier_responsibility_matrix",
            "third_party_component_risk_map",
            "monitoring_plan",
        ],
        "scoring_weights": {
            "presence": 0.30,
            "completeness": 0.30,
            "contractual_binding": 0.25,
            "monitoring": 0.15,
        },
    },
}


def get_evidence_catalog() -> Dict[str, Dict[str, Any]]:
    """Human-readable catalog of evidence artifact types."""
    return {
        "watermark_spec": {
            "name": "Watermark / Marking Technical Specification",
            "description": "Detailed description of the machine-readable marking method (imperceptible watermark, structural, etc.), algorithm family, key management, and intended robustness properties.",
            "preferred_formats": ["PDF", "MD", "technical whitepaper"],
        },
        "metadata_provenance_spec": {
            "name": "Provenance Metadata Specification (e.g. C2PA)",
            "description": "Specification of digitally signed, timestamped metadata that records AI generation/manipulation and interoperable identifiers.",
            "preferred_formats": ["PDF", "JSON schema", "C2PA manifest example"],
        },
        "detection_api_or_tool": {
            "name": "Detection Mechanism / Public Tool",
            "description": "Description or access to a detection capability (API, local tool, or EU-localised free detector) that can identify the vendor's marked content.",
            "preferred_formats": ["API docs", "tool URL + methodology", "binary + docs"],
        },
        "robustness_test_report": {
            "name": "Robustness & Attack Resistance Test Report",
            "description": "Empirical evaluation of mark survival under compression, cropping, resizing, paraphrasing, translation, screenshots, and known scrubbing/spoofing attacks. Must state limitations clearly.",
            "preferred_formats": ["PDF test report", "reproducible notebook"],
        },
        "interoperability_statement": {
            "name": "Interoperability & Standards Alignment Statement",
            "description": "Statement on use of open standards (C2PA, etc.), multi-layer approach, and compatibility with third-party detectors.",
            "preferred_formats": ["PDF", "MD"],
        },
        "technical_feasibility_assessment": {
            "name": "Technical Feasibility Assessment",
            "description": "Honest assessment of remaining technical gaps (especially for text) and roadmap, consistent with 'as far as technically feasible'.",
            "preferred_formats": ["PDF"],
        },
        "ui_disclosure_design": {
            "name": "UI / UX Disclosure Design Evidence",
            "description": "Screenshots, design specs or recordings showing how users are informed they are interacting with an AI system.",
            "preferred_formats": ["PDF", "PNG/JPG set", "Figma export"],
        },
        "system_prompt_evidence": {
            "name": "System Prompt / Policy Evidence",
            "description": "Relevant system instructions or policy text that enforces disclosure behaviour.",
            "preferred_formats": ["TXT", "MD", "PDF"],
        },
        "labelling_policy": {
            "name": "Deepfake / Synthetic Content Labelling Policy",
            "description": "Internal policy defining when and how deepfakes and public-interest AI text must be labelled.",
            "preferred_formats": ["PDF", "MD"],
        },
        "ui_label_examples": {
            "name": "Label / Disclaimer Visual Examples",
            "description": "Examples of visible labels, icons or disclaimers as presented to end users.",
            "preferred_formats": ["PDF", "PNG set"],
        },
        "human_review_process": {
            "name": "Human Review / Editorial Control Process",
            "description": "Description of human review processes that may exempt certain public-interest text from mandatory labelling.",
            "preferred_formats": ["PDF", "MD"],
        },
        "ai_policy": {
            "name": "AI Policy Document",
            "description": "Organisational AI policy covering development, deployment and third-party use.",
            "preferred_formats": ["PDF"],
        },
        "risk_assessment_records": {
            "name": "AI Risk Assessment Records",
            "description": "Dated, version-controlled risk assessments for relevant AI systems or services.",
            "preferred_formats": ["PDF", "XLSX"],
        },
        "impact_assessment": {
            "name": "AI Impact / Fundamental Rights Assessment",
            "description": "Assessment of impacts on individuals, groups and society.",
            "preferred_formats": ["PDF"],
        },
        "supplier_controls": {
            "name": "Supplier / Third-Party AI Controls",
            "description": "Controls, questionnaires and contractual flow-downs applied to AI vendors and model providers.",
            "preferred_formats": ["PDF", "XLSX"],
        },
        "supplier_responsibility_matrix": {
            "name": "Supplier Responsibility Matrix",
            "description": "Matrix allocating responsibilities between buyer and AI supplier for data, model, monitoring, incidents, etc.",
            "preferred_formats": ["XLSX", "PDF"],
        },
        "third_party_component_risk_map": {
            "name": "Third-Party Component Risk Map",
            "description": "Map of foundation models, APIs, data sources and their associated risks for the service under review.",
            "preferred_formats": ["PDF", "XLSX"],
        },
        "monitoring_plan": {
            "name": "Ongoing Monitoring & Evaluation Plan",
            "description": "How the vendor monitors marking effectiveness, detection rates, and compliance drift over time.",
            "preferred_formats": ["PDF", "MD"],
        },
        "code_of_practice_commitment": {
            "name": "Code of Practice Commitment / Alignment Statement",
            "description": "Statement of alignment with the EU Code of Practice on Transparency of AI-Generated Content.",
            "preferred_formats": ["PDF"],
        },
        "gap_analysis": {
            "name": "Gap Analysis vs Article 50 / Code of Practice",
            "description": "Documented gaps and remediation plan against Article 50 requirements.",
            "preferred_formats": ["PDF"],
        },
        "user_testing_report": {
            "name": "User Testing / Clarity Evaluation Report",
            "description": "Evidence that disclosures are understandable to reasonably well-informed users.",
            "preferred_formats": ["PDF"],
        },
    }