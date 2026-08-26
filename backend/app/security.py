"""Password hashing and short-lived signed bearer tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
from datetime import UTC, datetime, timedelta

from .config import settings

HASH_ITERATIONS = 600_000
PASSWORD_POLICY_MESSAGE = (
    "Use at least 8 characters, including 1 uppercase letter, 1 special character, and 4 digits."
)


def password_policy_error(password: str) -> str:
    has_uppercase = any("A" <= character <= "Z" for character in password)
    digit_count = sum("0" <= character <= "9" for character in password)
    has_special = any(
        not character.isalnum() and not character.isspace() for character in password
    )
    if len(password) < 8 or not has_uppercase or digit_count < 4 or not has_special:
        return PASSWORD_POLICY_MESSAGE
    return ""


def _base64_encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def _base64_decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, HASH_ITERATIONS)
    return f"pbkdf2_sha256${HASH_ITERATIONS}${_base64_encode(salt)}${_base64_encode(digest)}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt, expected = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode(),
            _base64_decode(salt),
            int(iterations),
        )
        return hmac.compare_digest(_base64_encode(digest), expected)
    except (TypeError, ValueError):
        return False


def create_token(user_id: int, session_id: str) -> str:
    expires_at = datetime.now(UTC) + timedelta(hours=settings.token_hours)
    payload = _base64_encode(
        json.dumps({"sub": user_id, "sid": session_id, "exp": int(expires_at.timestamp())}).encode()
    )
    signature = hmac.new(settings.token_secret.encode(), payload.encode(), hashlib.sha256).digest()
    return f"{payload}.{_base64_encode(signature)}"


def read_token(token: str) -> tuple[int, str] | None:
    try:
        payload, supplied_signature = token.split(".", 1)
        expected_signature = hmac.new(
            settings.token_secret.encode(),
            payload.encode(),
            hashlib.sha256,
        ).digest()
        if not hmac.compare_digest(_base64_decode(supplied_signature), expected_signature):
            return None
        body = json.loads(_base64_decode(payload))
        if int(body["exp"]) <= int(datetime.now(UTC).timestamp()):
            return None
        return int(body["sub"]), str(body["sid"])
    except (KeyError, TypeError, ValueError, json.JSONDecodeError):
        return None
