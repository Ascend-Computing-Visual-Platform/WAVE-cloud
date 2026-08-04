from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import re

import httpx


_SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")


class ArtifactIntegrityError(RuntimeError):
    pass


class ArtifactTooLargeError(ArtifactIntegrityError):
    pass


@dataclass(frozen=True)
class ArtifactVerification:
    expected_sha256: str
    computed_sha256: str
    size_bytes: int

    @property
    def matched(self) -> bool:
        return self.expected_sha256 == self.computed_sha256


def verify_url_sha256(
    url: str,
    expected_sha256: str,
    *,
    max_bytes: int,
    timeout_seconds: float,
    client: httpx.Client | None = None,
) -> ArtifactVerification:
    expected = expected_sha256.strip().lower()
    if not _SHA256_RE.fullmatch(expected):
        raise ArtifactIntegrityError("Artifact manifest contains an invalid SHA-256")
    if max_bytes <= 0:
        raise ArtifactIntegrityError("Artifact verification size limit is invalid")

    owns_client = client is None
    active_client = client or httpx.Client(
        timeout=httpx.Timeout(timeout_seconds, connect=min(timeout_seconds, 20.0)),
        follow_redirects=False,
    )
    digest = sha256()
    total = 0
    try:
        with active_client.stream("GET", url) as response:
            response.raise_for_status()
            content_length = response.headers.get("content-length")
            if content_length:
                try:
                    declared_size = int(content_length)
                except ValueError as exc:
                    raise ArtifactIntegrityError(
                        "Artifact response contains an invalid Content-Length"
                    ) from exc
                if declared_size > max_bytes:
                    raise ArtifactTooLargeError(
                        f"Artifact exceeds verification limit ({max_bytes} bytes)"
                    )
            for chunk in response.iter_bytes(chunk_size=1024 * 1024):
                total += len(chunk)
                if total > max_bytes:
                    raise ArtifactTooLargeError(
                        f"Artifact exceeds verification limit ({max_bytes} bytes)"
                    )
                digest.update(chunk)
    except httpx.HTTPError as exc:
        raise ArtifactIntegrityError(f"Artifact download failed: {exc}") from exc
    finally:
        if owns_client:
            active_client.close()

    return ArtifactVerification(
        expected_sha256=expected,
        computed_sha256=digest.hexdigest(),
        size_bytes=total,
    )
