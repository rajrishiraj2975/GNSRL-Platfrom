"""FastAPI application factory for the GNSRL administration service."""

import asyncio
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .database import (
    Base,
    SessionLocal,
    engine,
    ensure_admin_identity_columns,
    ensure_admin_workflow_columns,
    ensure_contact_columns,
    ensure_content_columns,
    ensure_email_message_columns,
    ensure_member_profile_columns,
    ensure_role_columns,
)
from .routers import (
    admin_content,
    admin_membership,
    admin_settings,
    admin_users,
    admin_workspace,
    auth,
    public,
)
from .seed import ensure_defaults
from .services.email_messages import process_due_email_deliveries, process_membership_renewal_reminders


async def process_scheduled_emails() -> None:
    """Poll the durable delivery queue without holding a request open."""
    while True:
        await asyncio.sleep(30)
        with SessionLocal() as db:
            await asyncio.to_thread(process_membership_renewal_reminders, db)
            await asyncio.to_thread(process_due_email_deliveries, db)


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    if not settings.turso_database_url and settings.database_url.startswith("sqlite") and engine.url.database:
        Path(engine.url.database).parent.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    ensure_contact_columns()
    ensure_admin_workflow_columns()
    ensure_member_profile_columns()
    ensure_content_columns()
    ensure_role_columns()
    ensure_admin_identity_columns()
    ensure_email_message_columns()
    with SessionLocal() as db:
        ensure_defaults(db)
    delivery_worker = asyncio.create_task(process_scheduled_emails())
    try:
        yield
    finally:
        delivery_worker.cancel()
        with suppress(asyncio.CancelledError):
            await delivery_worker


app = FastAPI(
    title=settings.app_name,
    version="3.5.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.frontend_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(admin_workspace.router, prefix="/api")
app.include_router(admin_users.router, prefix="/api")
app.include_router(admin_settings.router, prefix="/api")
app.include_router(admin_content.router, prefix="/api")
app.include_router(admin_membership.router, prefix="/api")
app.include_router(public.router, prefix="/api")

if not settings.blob_read_write_token:
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")


@app.get("/api/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok", "version": "3.5.0", "release": "GNSRL Website v3.5.0"}
