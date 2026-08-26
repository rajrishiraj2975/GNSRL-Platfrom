"""Content slug generation."""

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import ContentEntry


def make_unique_slug(db: Session, header: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", header.lower()).strip("-") or "content"
    slug = base
    suffix = 2
    while db.scalar(select(ContentEntry.id).where(ContentEntry.slug == slug)):
        slug = f"{base}-{suffix}"
        suffix += 1
    return slug
