from __future__ import annotations

import secrets

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import Settings, get_settings

_bearer = HTTPBearer(auto_error=False)


async def verify_token(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    settings: Settings = Depends(get_settings),
) -> None:
    if not settings.auth_token:
        # Fail closed: an unauthenticated GPU host is an open inference/storage
        # proxy. Dev setups must opt in explicitly.
        if settings.allow_unauthenticated:
            return
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "No WAVE_ANNOT_AUTH_TOKEN configured. Set one, or set "
                "WAVE_ANNOT_ALLOW_UNAUTHENTICATED=true to explicitly permit "
                "unauthenticated access (development only)."
            ),
        )

    if creds is None or not secrets.compare_digest(
        creds.credentials, settings.auth_token
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing auth token",
        )
