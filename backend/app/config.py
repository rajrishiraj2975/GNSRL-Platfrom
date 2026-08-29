"""Environment-backed settings with safe local defaults."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = BACKEND_ROOT.parent

PACKAGED_PRIMARY_SUPER_ADMIN_EMAIL = "arorasaksham88@gmail.com"
PACKAGED_PRIMARY_SUPER_ADMIN_NAME = "Saksham Arora"
PACKAGED_PRIMARY_SUPER_ADMIN_PASSWORD_HASH = (
    "pbkdf2_sha256$600000$7NCF8pP8pWt8-u3zJy_68Q$"
    "KNOVslnSoG3YwPioery7wSi9iGOf-QYN9qQJ3jVEzP8"
)


def _load_env_file() -> None:
    env_path = BACKEND_ROOT / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_env_file()


@dataclass(frozen=True)
class Settings:
    app_name: str = "GNSRL Administration API"
    database_url: str = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{(BACKEND_ROOT / 'data' / 'gnsrl.db').as_posix()}",
    )
    turso_database_url: str = os.getenv("TURSO_DATABASE_URL", "")
    turso_auth_token: str = os.getenv("TURSO_AUTH_TOKEN", "")
    token_secret: str = os.getenv("TOKEN_SECRET", "local-development-secret-change-me")
    token_hours: int = int(os.getenv("TOKEN_HOURS", "12"))
    frontend_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv(
            "FRONTEND_ORIGIN",
            "http://localhost:3000,http://localhost:3001,http://localhost:3003,http://127.0.0.1:3001",
        ).split(",")
        if origin.strip()
    )
    public_url: str = os.getenv("BACKEND_PUBLIC_URL", "http://localhost:8010")
    upload_dir: Path = Path(os.getenv("UPLOAD_DIR", BACKEND_ROOT / "uploads"))
    max_upload_bytes: int = int(os.getenv("MAX_UPLOAD_BYTES", str(4 * 1024 * 1024)))
    blob_read_write_token: str = os.getenv("BLOB_READ_WRITE_TOKEN", "")
    frontend_public_url: str = os.getenv("FRONTEND_PUBLIC_URL", "http://127.0.0.1:3001")
    smtp_host: str = os.getenv("SMTP_HOST", "")
    smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
    smtp_username: str = os.getenv("SMTP_USERNAME", "")
    smtp_password: str = os.getenv("SMTP_PASSWORD", "")
    reset_email_from: str = os.getenv("RESET_EMAIL_FROM", "")


settings = Settings()
