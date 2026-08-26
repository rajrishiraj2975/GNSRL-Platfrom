"""Program, publication and managed-image administration."""

from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Query, UploadFile, status
from sqlalchemy import case, func, select, update

from ..dependencies import CurrentUser, Database
from ..models import ContentEntry
from ..schemas import ContentPayload, ContentView
from ..services.content import make_unique_slug
from ..services.uploads import store_image

router = APIRouter(prefix="/admin", tags=["admin content"])
ON_SCREEN_LIMIT = 8


def enforce_onscreen_limit(db: Database, kind: str, preferred_id: int | None = None) -> None:
    if kind == "insight":
        db.execute(
            update(ContentEntry)
            .where(
                ContentEntry.kind == "insight",
                ContentEntry.interview_format == "video",
                func.trim(ContentEntry.external_url) == "",
                ContentEntry.workflow_status.in_(["live", "record"]),
            )
            .values(workflow_status="non_searchable", is_published=False, is_searchable=False)
        )
    db.execute(
        update(ContentEntry)
        .where(ContentEntry.kind == kind, ContentEntry.workflow_status.in_(["live", "record"]))
        .values(is_published=True, is_searchable=True)
    )
    db.execute(
        update(ContentEntry)
        .where(ContentEntry.kind == kind, ContentEntry.workflow_status == "non_searchable")
        .values(is_published=False, is_searchable=False)
    )
    priority = case((ContentEntry.id == preferred_id, 0), else_=1) if preferred_id else ContentEntry.id.desc()
    entries = list(
        db.scalars(
            select(ContentEntry)
            .where(ContentEntry.kind == kind, ContentEntry.workflow_status == "live")
            .order_by(priority, ContentEntry.created_at.desc(), ContentEntry.id.desc())
        )
    )
    for entry in entries[ON_SCREEN_LIMIT:]:
        entry.workflow_status = "record"
        entry.is_published = True
        entry.is_searchable = True
    if len(entries) > ON_SCREEN_LIMIT:
        db.flush()


@router.get("/content", response_model=list[ContentView])
def list_content(
    _: CurrentUser,
    db: Database,
    kind: str | None = Query(default=None, pattern="^(program|publication|insight)$"),
) -> list[ContentEntry]:
    if kind:
        enforce_onscreen_limit(db, kind)
        db.commit()
    query = select(ContentEntry).order_by(ContentEntry.created_at.desc())
    if kind:
        query = query.where(ContentEntry.kind == kind)
    return list(db.scalars(query))


@router.post("/content", response_model=ContentView, status_code=status.HTTP_201_CREATED)
def create_content(payload: ContentPayload, _: CurrentUser, db: Database) -> ContentEntry:
    if payload.kind == "insight" and payload.is_featured:
        db.execute(update(ContentEntry).where(ContentEntry.kind == "insight").values(is_featured=False))
    entry = ContentEntry(
        **payload.model_dump(),
        slug=make_unique_slug(db, payload.header),
    )
    db.add(entry)
    db.flush()
    if entry.workflow_status == "live":
        enforce_onscreen_limit(db, entry.kind, entry.id)
    db.commit()
    db.refresh(entry)
    return entry


@router.put("/content/{entry_id}", response_model=ContentView)
def update_content(
    entry_id: int,
    payload: ContentPayload,
    _: CurrentUser,
    db: Database,
) -> ContentEntry:
    entry = db.get(ContentEntry, entry_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Content entry not found")
    if payload.kind == "insight" and payload.is_featured:
        db.execute(
            update(ContentEntry)
            .where(ContentEntry.kind == "insight", ContentEntry.id != entry_id)
            .values(is_featured=False)
        )
    for field, value in payload.model_dump().items():
        setattr(entry, field, value)
    if entry.workflow_status == "live":
        enforce_onscreen_limit(db, entry.kind, entry.id)
    db.commit()
    db.refresh(entry)
    return entry


@router.post("/uploads", status_code=status.HTTP_201_CREATED)
async def upload_image(
    _: CurrentUser,
    image: Annotated[UploadFile, File()],
) -> dict[str, str]:
    return {"url": await store_image(image)}
