"""Match result schemas."""

from pydantic import BaseModel, Field


class JobMatchOut(BaseModel):
    job_id: int
    score: float
    quality_label: str | None = None
    title: str
    company: str
    location: str | None
    url: str
    job_board: str
    source_label: str | None = None
    badges: list[str] = []
    match_reason: str | None = None
    matched_listing_skills: list[str] = Field(default_factory=list)
    unconfirmed_listing_skills: list[str] = Field(default_factory=list)


class JobMatchListOut(BaseModel):
    items: list[JobMatchOut]
    total: int
