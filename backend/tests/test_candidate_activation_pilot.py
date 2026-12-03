"""Cross-person, cutoff and attribution regressions in the candidate pilot."""

import json
from datetime import datetime, timedelta

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, text

from app.database.models import Candidate, Job, JobMatch, JobMatchFeedback, ProductFunnelEvent, User
from app.services.activation_ttv_metrics import build_activation_funnel_extension
from app.services.candidate_activation_pilot import useful_within_24h, waiting_for_first_match
from app.services.job_match_feedback import upsert_feedback
from app.services.product_funnel import build_funnel_snapshot
from tests.test_activation_ttv import _client_with_db
from tests.test_auth_integration import _sqlite_session

AS_OF = datetime(2024, 8, 20, 12)
DAY = timedelta(days=1)
HOUR = timedelta(hours=1)


def user(db, name, created, *, excluded=False):
    row = User(email=f"{name}@example.invalid", created_at=created, exclude_from_product_metrics=excluded)
    db.add(row)
    db.flush()
    return row


def event(db, row, name, at, **props):
    db.add(
        ProductFunnelEvent(
            user_id=row.id, persona="candidate", event_name=name, occurred_at=at, properties_json=json.dumps(props)
        )
    )


def job(db, name):
    row = Job(
        job_board="pracuj.pl", external_id=name, title=name, company="Test", url="https://pracuj.pl/oferta/test"
    )
    db.add(row)
    db.flush()
    return row


def test_waiting_cohort_uses_same_person_ignores_future_and_pages_oldest_first():
    with _sqlite_session() as db:
        anna = user(db, "anna", AS_OF - 4 * DAY)
        piotr = user(db, "piotr", AS_OF - 50 * DAY)
        old = user(db, "old", AS_OF - 81 * DAY)
        saved = user(db, "saved", AS_OF - 3 * DAY)
        smoke = user(db, "excluded", AS_OF - 3 * DAY, excluded=True)
        for person, when in (
            (anna, AS_OF - 3 * HOUR),
            (piotr, AS_OF - 31 * DAY),
            (saved, AS_OF - HOUR),
            (smoke, AS_OF - 2 * HOUR),
        ):
            event(db, person, "onboarding_completed", when)
        old.onboarding_completed_at = AS_OF - 80 * DAY
        event(db, old, "activation_matching_failed", AS_OF - 79 * DAY, failure_category="worker_unavailable")
        event(db, anna, "activation_matching_failed", AS_OF - 2 * HOUR, failure_category="worker_unavailable")
        event(db, anna, "activation_matching_completed", AS_OF - HOUR, match_count_bucket="0")
        event(db, anna, "first_match", AS_OF + HOUR)
        event(db, anna, "onboarding_completed", AS_OF)
        event(db, piotr, "first_match", AS_OF - HOUR)
        event(db, piotr, "activation_first_match_created", AS_OF)
        candidate = Candidate(user_id=saved.id, name="Saved")
        db.add(candidate)
        db.flush()
        db.add(JobMatch(candidate_id=candidate.id, job_id=job(db, "saved").id, score=75, created_at=AS_OF))
        db.commit()
        window = build_activation_funnel_extension(db, date_from=AS_OF - DAY, date_to=AS_OF)
        assert window["users_without_first_match"] == 1
        assert window["conversion_rates"]["onboarding_to_first_match"] == 0.5
        page = waiting_for_first_match(db, as_of=AS_OF, offset=0, limit=1)
        assert page["total"] == 2
        assert page["rows"] == [
            {"user_id": old.id, "waiting_minutes": 80 * 24 * 60, "reason": "worker_unavailable"}
        ]
        assert waiting_for_first_match(db, as_of=AS_OF, offset=1, limit=1)["rows"] == [
            {"user_id": anna.id, "waiting_minutes": 180, "reason": "zero_matches"}
        ]


def test_usefulness_inclusive_24h_and_distinct_candidates_even_when_unrated():
    with _sqlite_session() as db:

        def signup(name, registered, *, profile=True, tracked=True, excluded=False):
            u = user(db, name, registered, excluded=excluded)
            if tracked:
                event(db, u, "signup_completed", registered)
            if not profile:
                return None
            c = Candidate(user_id=u.id, name=name, created_at=registered)
            db.add(c)
            db.flush()
            return c

        def rating(c, title, first, positive=None):
            db.add(
                JobMatchFeedback(
                    candidate_id=c.id,
                    job_id=job(db, title).id,
                    created_at=first,
                    updated_at=AS_OF,
                    feedback_value="not_now",
                    first_useful_at=positive,
                )
            )

        first = AS_OF - 2 * DAY
        yes = signup("positive", first)
        rating(yes, "a", first, first + DAY)
        rating(yes, "b", first + HOUR, first + 2 * HOUR)
        late = signup("late", first, tracked=False)  # OAuth profile, no signup event
        rating(late, "c", first + HOUR, first + DAY + timedelta(seconds=1))
        signup("unrated", AS_OF - DAY, profile=False)
        signup("pending", AS_OF - HOUR)
        signup("unclassified", first, profile=False, tracked=False)
        signup("excluded", first, excluded=True)
        signup("outside", first - 50 * DAY)
        db.commit()
        stats = useful_within_24h(db, since=AS_OF - 30 * DAY, as_of=AS_OF)
        assert stats == {
            "mature_signups": 3,
            "useful": 1,
            "unrated": 1,
            "rated_without_confirmed_useful": 1,
            "observation_pending": 1,
            "unclassified_accounts": 1,
            "rate": 0.3333,
        }
        empty = useful_within_24h(db, since=AS_OF - HOUR, as_of=AS_OF)
        assert empty["rate"] is None and empty["observation_pending"] == 1


def test_all_time_conversion_does_not_credit_an_unrelated_person():
    with _sqlite_session() as db:
        waiting = user(db, "waiting", AS_OF - DAY)
        other = user(db, "other", AS_OF - DAY)
        event(db, waiting, "onboarding_completed", AS_OF)
        event(db, other, "first_match", AS_OF)
        db.commit()
        assert build_funnel_snapshot(db)["conversion"]["onboarding_to_first_match_pct"] == 0.0


def test_feedback_preserves_first_positive_across_edits_and_retries():
    with _sqlite_session() as db:
        u = user(db, "edit", AS_OF)
        c = Candidate(user_id=u.id, name="Edit")
        db.add(c)
        j = job(db, "edit")
        db.commit()

        def save(value):
            return upsert_feedback(db, candidate_id=c.id, job_id=j.id, feedback_value=value)

        assert save("not_now").first_useful_at is None
        timestamp = save("relevant").first_useful_at
        assert timestamp is not None
        assert save("relevant").updated_at == timestamp
        assert save("not_relevant").first_useful_at == timestamp
        assert save("apply_intent").first_useful_at == timestamp
        assert db.query(JobMatchFeedback).count() == 1


def test_pilot_endpoint_requires_ops_and_distinguishes_empty_from_zero(monkeypatch):
    client, db, app, settings = _client_with_db(monkeypatch)
    try:
        path = "/api/v1/admin/candidate-activation"
        assert client.get(path).status_code == 401
        result = client.get(path, headers={"Authorization": "Bearer ops-secret"})
        assert result.status_code == 200 and result.json()["feedback_24h"]["rate"] is None
        assert result.json()["waiting"]["rows"] == []
    finally:
        app.dependency_overrides.clear()
        settings.cache_clear()
        db.close()


def test_migration_backfills_only_the_last_known_positive_and_reverses():
    from importlib.util import module_from_spec, spec_from_file_location
    from pathlib import Path

    spec = spec_from_file_location(
        "pilot_migration", Path(__file__).parents[1] / "alembic/versions/142_match_feedback_first_useful.py"
    )
    migration = module_from_spec(spec)
    spec.loader.exec_module(migration)
    with create_engine("sqlite://").begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE job_match_feedback (id INTEGER, feedback_value TEXT, created_at DATETIME, updated_at DATETIME)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO job_match_feedback VALUES (1, 'relevant', '2026-01-01', '2026-01-03'), (2, 'not_now', '2026-01-01', '2026-01-02')"
            )
        )
        with Operations.context(MigrationContext.configure(conn)):
            migration.upgrade()
            assert conn.execute(
                text("SELECT first_useful_at FROM job_match_feedback ORDER BY id")
            ).scalars().all() == ["2026-01-03", None]
            migration.downgrade()
            migration.upgrade()
