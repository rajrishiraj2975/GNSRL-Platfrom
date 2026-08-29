"""Shared verified TLS policy for compatibility SMTP clients."""

from __future__ import annotations

import ssl


def verified_smtp_tls_context() -> ssl.SSLContext:
    """Return a certificate-verifying TLS 1.2+ client context."""
    context = ssl.create_default_context()
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    return context
