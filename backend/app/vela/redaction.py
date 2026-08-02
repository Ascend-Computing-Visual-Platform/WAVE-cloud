"""Small, deterministic redaction helpers for Agent traces and errors."""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from typing import Any

_SECRET_KEY = re.compile(
    r"(authorization|api[-_]?key|access[-_]?key|secret|token|password|credential|"
    r"\bak\b|\bsk\b)",
    re.IGNORECASE,
)
_BEARER = re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/=-]+")
_WAVE_TOKEN = re.compile(r"\bwave_pat_[A-Za-z0-9_-]+")


def redact(value: Any, *, depth: int = 0) -> Any:
    """Return a JSON-safe redacted copy with bounded recursion."""

    if depth > 6:
        return "[truncated]"
    if isinstance(value, Mapping):
        result: dict[str, Any] = {}
        for raw_key, child in value.items():
            key = str(raw_key)
            result[key] = (
                "[redacted]"
                if _SECRET_KEY.search(key)
                else redact(child, depth=depth + 1)
            )
        return result
    if isinstance(value, Sequence) and not isinstance(value, (str, bytes, bytearray)):
        return [redact(child, depth=depth + 1) for child in list(value)[:100]]
    if isinstance(value, (bytes, bytearray)):
        return f"[{len(value)} bytes]"
    if isinstance(value, str):
        bounded = value[:4000]
        bounded = _BEARER.sub("Bearer [redacted]", bounded)
        return _WAVE_TOKEN.sub("wave_pat_[redacted]", bounded)
    if value is None or isinstance(value, (bool, int, float)):
        return value
    return str(value)[:1000]


def safe_error_message(exc: BaseException) -> str:
    """Sanitize an exception without returning traceback or credentials."""

    message = str(redact(str(exc))).strip()
    return message[:500] or exc.__class__.__name__
