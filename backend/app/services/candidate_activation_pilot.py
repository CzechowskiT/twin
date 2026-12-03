"""Candidate activation cohorts and the operator's outstanding first matches."""

import json
from datetime import datetime, timedelta

from sqlalchemy import case, func, or_, select, union_all
from sqlalchemy.orm import Session

from app.database.models import Candidate, JobMatch, JobMatchFeedback, ProductFunnelEvent, User

FIRST_MATCH = ("first_match", "activation_first_match_created")
MATCHING_STAGES = (
    "activation_matching_not_eligible",
    "activation_matching_eligible",
    "activation_matching_dispatched",
    "activation_matching_started",
    "activation_matching_completed",
    "activation_matching_failed",
)


def _onboardings(db, *, until, persona, excluded, cohort=None, since=None):
    e = ProductFunnelEvent
    events = select(e.user_id.label("uid"), e.occurred_at.label("ts")).where(
        e.event_name == "onboarding_completed",
        e.user_id.is_not(None),
        e.occurred_at <= until,
    )
    if persona:
        events = events.where(e.persona == persona)
    if cohort:
        events = events.where(e.signup_week == cohort)
    # The account timestamp also covers completed profiles from periods without telemetry.
    if persona == "candidate" and not cohort:
        durable = select(User.id, User.onboarding_completed_at).where(User.onboarding_completed_at <= until)
        starts = union_all(events, durable).subquery()
    else:
        starts = events.subquery()
    first = func.min(starts.c.ts)
    q = db.query(starts.c.uid, first.label("started_at")).group_by(starts.c.uid)
    if excluded:
        q = q.filter(starts.c.uid.not_in(excluded))
    if since is not None:
        q = q.having(first >= since)
    return q.subquery()


def _has_match(starts, *, until, persona):
    e = ProductFunnelEvent
    q = select(e.id).where(e.user_id == starts.c.uid, e.event_name.in_(FIRST_MATCH), e.occurred_at <= until)
    if persona:
        q = q.where(e.persona == persona)
    if persona != "candidate":
        return q.exists()
    saved = (
        select(JobMatch.id)
        .join(Candidate, Candidate.id == JobMatch.candidate_id)
        .where(
            Candidate.user_id == starts.c.uid,
            JobMatch.created_at <= until,
        )
    )
    return or_(q.exists(), saved.exists())


def first_match_counts(db: Session, *, since, until, persona, excluded, cohort):
    starts = _onboardings(db, since=since, until=until, persona=persona, excluded=excluded, cohort=cohort)
    matched = _has_match(starts, until=until, persona=persona)
    total, with_match = db.query(func.count(), func.count(case((matched, 1)))).select_from(starts).one()
    return total, with_match


def _waiting_reason(name, raw):
    try:
        props = json.loads(raw or "{}")
    except (TypeError, ValueError):
        props = {}
    props = props if isinstance(props, dict) else {}
    if name == "activation_matching_completed":
        return "zero_matches" if props.get("match_count_bucket") == "0" else "delivery_unconfirmed"
    if name in ("activation_matching_failed", "activation_matching_not_eligible") and props.get(
        "failure_category"
    ) in ("no_candidate", "profile_incomplete"):
        return "incomplete_profile"
    if name == "activation_matching_failed":
        return "worker_unavailable" if props.get("failure_category") == "worker_unavailable" else "failed"
    if name == "activation_matching_not_eligible":
        return "ineligible"
    return {
        "activation_matching_started": "running",
        "activation_matching_dispatched": "queued",
        "activation_matching_eligible": "eligible",
    }.get(name, "unknown")


def waiting_for_first_match(db: Session, *, as_of: datetime, offset: int, limit: int):
    excluded = select(User.id).where(User.exclude_from_product_metrics.is_(True))
    starts = _onboardings(db, until=as_of, persona="candidate", excluded=(), since=None)
    waiting = db.query(starts).filter(
        starts.c.uid.not_in(excluded), ~_has_match(starts, until=as_of, persona="candidate")
    )
    total = waiting.count()
    page = waiting.order_by(starts.c.started_at, starts.c.uid).offset(offset).limit(limit).all()
    # Read only the most recent stage for each person on this page, after their onboarding.
    ids = [row.uid for row in page]
    latest = {}
    if ids:
        e = ProductFunnelEvent
        stages = (
            db.query(
                e.user_id,
                e.event_name,
                e.properties_json,
                func.row_number()
                .over(partition_by=e.user_id, order_by=(e.occurred_at.desc(), e.id.desc()))
                .label("rank"),
            )
            .join(starts, starts.c.uid == e.user_id)
            .filter(
                e.user_id.in_(ids),
                e.persona == "candidate",
                e.event_name.in_(MATCHING_STAGES),
                e.occurred_at.between(starts.c.started_at, as_of),
            )
            .subquery()
        )
        latest = {
            uid: _waiting_reason(name, props)
            for uid, name, props in db.query(
                stages.c.user_id, stages.c.event_name, stages.c.properties_json
            ).filter(stages.c.rank == 1)
        }
    return {
        "total": total,
        "offset": offset,
        "limit": limit,
        "rows": [
            {
                "user_id": row.uid,
                "waiting_minutes": int((as_of - row.started_at).total_seconds() // 60),
                "reason": latest.get(row.uid, "unknown"),
            }
            for row in page
        ],
    }


def useful_within_24h(db: Session, *, since: datetime, as_of: datetime):
    e = ProductFunnelEvent
    # Email registration emits a candidate signup even before a profile exists.
    # Social sign-in creates a candidate profile. Anchor both paths to the actual account creation.
    signup = (
        select(e.id)
        .where(
            e.user_id == User.id,
            e.event_name == "signup_completed",
            e.persona == "candidate",
            e.occurred_at <= as_of,
        )
        .exists()
    )
    profile = select(Candidate.id).where(Candidate.user_id == User.id, Candidate.created_at <= as_of).exists()
    accounts = db.query(User.id.label("uid"), User.created_at.label("registered")).filter(
        User.created_at.between(since, as_of),
        User.exclude_from_product_metrics.is_(False),
    )
    identified = or_(signup, profile)
    unclassified = accounts.filter(~identified).count()
    cohort = accounts.filter(identified).subquery()
    f = JobMatchFeedback
    rows = (
        db.query(
            cohort.c.registered,
            func.min(case((f.created_at.between(cohort.c.registered, as_of), f.created_at))),
            func.min(case((f.first_useful_at.between(cohort.c.registered, as_of), f.first_useful_at))),
        )
        .select_from(cohort)
        .outerjoin(Candidate, Candidate.user_id == cohort.c.uid)
        .outerjoin(
            f,
            f.candidate_id == Candidate.id,
        )
        .group_by(cohort.c.uid, cohort.c.registered)
    )
    mature = useful = rated = pending = 0
    for registered, first_rating, first_useful in rows:
        deadline = registered + timedelta(hours=24)
        if deadline > as_of:
            pending += 1
            continue
        mature += 1
        rated += int(first_rating is not None and first_rating <= deadline)
        useful += int(first_useful is not None and first_useful <= deadline)
    return {
        "mature_signups": mature,
        "useful": useful,
        "unrated": mature - rated,
        "rated_without_confirmed_useful": rated - useful,
        "observation_pending": pending,
        "unclassified_accounts": unclassified,
        "rate": round(useful / mature, 4) if mature else None,
    }
