from __future__ import annotations

import uuid


def _uuid() -> str:
    return str(uuid.uuid4())
