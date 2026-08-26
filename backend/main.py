"""Convenient Uvicorn entry point: backend.main:app."""

from .app.main import app

__all__ = ["app"]
