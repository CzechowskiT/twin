"""Preserve the earliest evidenced positive assessment of a job."""

import sqlalchemy as sa
from alembic import op

revision: str = "142_match_feedback_first_useful"
down_revision: str = "141_practice_eval_provider_execution"
branch_labels: tuple[str, ...] | None = None
depends_on: tuple[str, ...] | None = None


def upgrade() -> None:
    op.add_column("job_match_feedback", sa.Column("first_useful_at", sa.DateTime(), nullable=True))
    # Older rows retained only the latest rating. Its timestamp is the earliest
    # positive evidence we can verify without guessing when a candidate changed their mind.
    op.execute(
        "UPDATE job_match_feedback SET first_useful_at = COALESCE(updated_at, created_at) "
        "WHERE feedback_value IN ('relevant', 'apply_intent')"
    )


def downgrade() -> None:
    op.drop_column("job_match_feedback", "first_useful_at")
