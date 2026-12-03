"""Per-job match feedback (distinct from product_feedback)."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.database.models import Job, JobMatchFeedback
from app.matching.quality_gate import FEEDBACK_VALUES
from app.matching.ranking import feed_dedupe_key


def list_feedback_by_candidate(db: Session, candidate_id: int) -> dict[int, str]:
    """Latest feedback value per job_id for a candidate."""
    rows = (
        db.query(JobMatchFeedback)
        .filter(JobMatchFeedback.candidate_id == candidate_id)
        .order_by(JobMatchFeedback.updated_at.desc())
        .all()
    )
    out: dict[int, str] = {}
    for row in rows:
        if row.job_id not in out:
            out[row.job_id] = row.feedback_value
    return out


def excluded_job_ids(db: Session, candidate_id: int) -> set[int]:
    """Jobs the candidate marked not_relevant — hide from ranking."""
    return {
        job_id
        for job_id, value in list_feedback_by_candidate(db, candidate_id).items()
        if value == "not_relevant"
    }


def excluded_feed_dedupe_keys(db: Session, candidate_id: int) -> set[str]:
    """Dedupe keys for not_relevant jobs — suppress sibling listings in the feed."""
    job_ids = excluded_job_ids(db, candidate_id)
    if not job_ids:
        return set()
    rows = db.query(Job).filter(Job.id.in_(job_ids)).all()
    return {feed_dedupe_key(job) for job in rows}


def apply_intent_job_ids(db: Session, candidate_id: int) -> set[int]:
    return {
        job_id
        for job_id, value in list_feedback_by_candidate(db, candidate_id).items()
        if value == "apply_intent"
    }


def relevant_job_ids(db: Session, candidate_id: int) -> set[int]:
    return {
        job_id
        for job_id, value in list_feedback_by_candidate(db, candidate_id).items()
        if value == "relevant"
    }


def not_now_job_ids(db: Session, candidate_id: int) -> set[int]:
    return {
        job_id
        for job_id, value in list_feedback_by_candidate(db, candidate_id).items()
        if value == "not_now"
    }


def upsert_feedback(
    db: Session,
    *,
    candidate_id: int,
    job_id: int,
    feedback_value: str,
) -> JobMatchFeedback:
    value = feedback_value.strip().lower()
    if value not in FEEDBACK_VALUES:
        raise ValueError(f"Invalid feedback_value: {feedback_value}")
    now = datetime.utcnow()
    table = JobMatchFeedback.__table__
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    stmt = insert(table).values(
        candidate_id=candidate_id, job_id=job_id, feedback_value=value,
        created_at=now, updated_at=now,
        first_useful_at=now if value in ("relevant", "apply_intent") else None,
    )
    db.execute(
        stmt.on_conflict_do_update(
            index_elements=[table.c.candidate_id, table.c.job_id],
            set_={
                "feedback_value": stmt.excluded.feedback_value,
                "updated_at": stmt.excluded.updated_at,
                "first_useful_at": func.coalesce(table.c.first_useful_at, stmt.excluded.first_useful_at),
            },
            where=table.c.feedback_value != stmt.excluded.feedback_value,
        )
    )
    db.commit()
    return db.query(JobMatchFeedback).populate_existing().filter_by(candidate_id=candidate_id, job_id=job_id).one()
