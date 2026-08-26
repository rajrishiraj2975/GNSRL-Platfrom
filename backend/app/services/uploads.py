"""Validated local image storage for admin-managed content."""

from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status

from ..config import settings

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def _upload_to_vercel_blob(filename: str, payload: bytes, content_type: str) -> str:
    from vercel.blob import BlobClient

    result = BlobClient().put(
        f"managed-content/{filename}",
        payload,
        access="public",
        content_type=content_type,
        add_random_suffix=True,
        token=settings.blob_read_write_token,
    )
    return result.url


async def store_image(upload: UploadFile) -> str:
    suffix = ALLOWED_IMAGE_TYPES.get(upload.content_type or "")
    if not suffix:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only JPG, PNG and WebP images are accepted",
        )
    payload = await upload.read(settings.max_upload_bytes + 1)
    if len(payload) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="Image exceeds the upload limit")
    filename = f"managed-content-{uuid4().hex}{suffix}"
    if settings.blob_read_write_token:
        return _upload_to_vercel_blob(filename, payload, upload.content_type or "image/jpeg")

    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    destination: Path = settings.upload_dir / filename
    destination.write_bytes(payload)
    return f"{settings.public_url.rstrip('/')}/uploads/{filename}"
