"""Read-only search of recently observed public Polish job board listings."""

from urllib.parse import urlsplit, urlunsplit

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.database.models import Job
from app.scrapers import justjoin, pracuj, rocketjobs
from app.services.market_coverage import apply_active_feed_filter


class JobSearchFilters(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)
    role: str = Field(min_length=2, max_length=100)
    location: str | None = Field(default=None, min_length=2, max_length=100)
    remote_only: bool = False
    limit: int = Field(default=5, ge=1, le=10)


def search_board_listings(db: Session, filters: JobSearchFilters) -> dict:
    sources = []
    for domain in (pracuj.JOB_BOARD, rocketjobs.JOB_BOARD, justjoin.JOB_BOARD):
        sources.append(
            and_(
                Job.job_board == domain,
                or_(
                    Job.url.startswith(f"https://{domain}/"),
                    Job.url.startswith(f"https://www.{domain}/"),
                ),
            )
        )
    query = apply_active_feed_filter(db.query(Job)).filter(
        or_(*sources),
        or_(Job.role_status.is_(None), Job.role_status.not_in(("paused", "archived", "closed"))),
    )
    for word in filters.role.split():
        query = query.filter(Job.title.icontains(word, autoescape=True))
    if filters.location:
        query = query.filter(Job.location.icontains(filters.location, autoescape=True))
    if filters.remote_only:
        query = query.filter(
            or_(Job.remote_percentage == 100, and_(Job.remote_percentage.is_(None), Job.work_mode == "remote"))
        )
    rows = query.order_by(Job.scraped_at.desc(), Job.id.desc()).limit(filters.limit).all()
    items = []
    for job in rows:
        url = urlsplit(job.url)
        items.append(
            {
                "title": job.title,
                "company": job.company,
                "location": job.location,
                "source": job.job_board,
                "url": urlunsplit((url.scheme, url.netloc, url.path, "", "")),
                "last_seen_at": job.scraped_at.isoformat() + "Z",
            }
        )
    return {"items": items}
