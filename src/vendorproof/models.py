"""
Data models for claims, evidence, scores and reports.
"""

from __future__ import annotations
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, HttpUrl
import uuid


class EvidenceStatus(str, Enum):
    MISSING = "missing"
    PROVIDED = "provided"
    PARTIAL = "partial"
    REJECTED = "rejected"
    VERIFIED = "verified"


class ClaimStatus(str, Enum):
    DRAFT = "draft"
    SUBMITTED = "submitted"
    UNDER_REVIEW = "under_review"
    SCORED = "scored"
    ACCEPTED = "accepted"
    CONDITIONAL = "conditional"
    REJECTED = "rejected"


class EvidenceArtifact(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    evidence_type: str
    title: str
    description: Optional[str] = None
    filename: Optional[str] = None
    content_hash: Optional[str] = None  # sha256 for integrity
    uploaded_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: EvidenceStatus = EvidenceStatus.PROVIDED
    reviewer_notes: Optional[str] = None
    technical_score: Optional[float] = None  # 0-1 internal quality of this artifact
    metadata: Dict[str, Any] = Field(default_factory=dict)


class VendorClaim(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    vendor_name: str
    product_or_service: str
    claim_category: str  # key from CLAIM_CATEGORIES
    claim_statement: str
    claimed_mechanisms: List[str] = Field(default_factory=list)  # e.g. ["C2PA", "imperceptible_watermark"]
    frameworks_targeted: List[str] = Field(default_factory=list)
    submitted_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: ClaimStatus = ClaimStatus.DRAFT
    evidence: List[EvidenceArtifact] = Field(default_factory=list)
    notes: Optional[str] = None


class DimensionScore(BaseModel):
    dimension: str
    weight: float
    raw_score: float  # 0-1
    weighted_score: float
    rationale: str
    missing_items: List[str] = Field(default_factory=list)


class ClaimScore(BaseModel):
    claim_id: str
    overall_score: float  # 0-100
    decision_band: str  # e.g. "APPROVE", "CONDITIONAL", "REMEDIATE", "REJECT"
    dimension_scores: List[DimensionScore]
    evidence_coverage: float  # fraction of required evidence types present
    technical_feasibility_notes: List[str] = Field(default_factory=list)
    recommendations: List[str] = Field(default_factory=list)
    scored_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    framework_alignment: Dict[str, Any] = Field(default_factory=dict)


class EvidenceRequest(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    claim_id: str
    required_types: List[str]
    optional_types: List[str] = Field(default_factory=list)
    deadline: Optional[datetime] = None
    instructions: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class VendorProfile(BaseModel):
    vendor_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    website: Optional[str] = None
    contact_email: Optional[str] = None
    claims: List[VendorClaim] = Field(default_factory=list)
    overall_risk_tier: Optional[str] = None


class ScoreReport(BaseModel):
    report_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    vendor_name: str
    product_or_service: str
    claim: VendorClaim
    score: ClaimScore
    generated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    brand: str = "VENDORPROOF AI · Cloud Dynasty"
    disclaimer: str = (
        "This score is an evidence-based decision-support output. "
        "It does not constitute legal advice, formal certification, or a conformity assessment "
        "under the EU AI Act, ISO/IEC 42001 or any other regime. Independent professional review is required."
    )