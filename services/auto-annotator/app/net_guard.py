"""URL validation and bounded downloads for user-supplied fetch targets.

Both the image fetcher and the model downloader take a caller-provided URL and
turn it into an outbound request from the GPU host. Without validation that is
an SSRF primitive: anyone who can reach the service could probe the host's
internal network or cloud metadata endpoints. This module centralises the
scheme/host checks and the size caps so both paths behave identically.
"""

from __future__ import annotations

import ipaddress
from pathlib import Path
from urllib.parse import urljoin, urlparse

import httpx

# Well-known cloud instance-metadata addresses. The link-local range is also
# rejected generically below, but Alibaba's 100.100.100.200 is not link-local.
_METADATA_HOSTS = {
    "169.254.169.254",
    "metadata.google.internal",
    "metadata.google.internal.",
    "100.100.100.200",
    "fd00:ec2::254",
}

MAX_REDIRECTS = 3
_CHUNK_SIZE = 65536


class FetchError(ValueError):
    """Raised when a fetch target is rejected or exceeds its size budget."""


def _host_matches(host: str, pattern: str) -> bool:
    pattern = pattern.strip().lower()
    if not pattern:
        return False
    if pattern.startswith("*."):
        return host.endswith(pattern[1:]) and host != pattern[2:]
    return host == pattern


def validate_fetch_url(url: str, allowed_hosts: list[str] | None = None) -> None:
    """Reject non-HTTP(S) schemes, metadata endpoints, and non-allowlisted hosts."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise FetchError(f"Unsupported URL scheme: {parsed.scheme or '(none)'}")

    host = parsed.hostname
    if not host:
        raise FetchError("URL has no host")

    host_l = host.lower()
    if host_l in _METADATA_HOSTS:
        raise FetchError("Refusing to fetch cloud metadata endpoint")

    try:
        ip = ipaddress.ip_address(host_l)
    except ValueError:
        ip = None
    if ip is not None and (ip.is_link_local or ip.is_unspecified or ip.is_multicast):
        raise FetchError(f"Refusing to fetch disallowed address: {host_l}")

    if allowed_hosts and not any(_host_matches(host_l, p) for p in allowed_hosts):
        raise FetchError(f"Host not in allowlist: {host_l}")


def _next_redirect(resp: httpx.Response, current_url: str) -> str:
    location = resp.headers.get("location")
    if not location:
        raise FetchError("Redirect response without Location header")
    return urljoin(current_url, location)


async def fetch_bytes(
    url: str,
    *,
    max_bytes: int,
    timeout: float,
    allowed_hosts: list[str] | None = None,
) -> bytes:
    """GET a URL, following a bounded number of redirects, capping body size."""
    current = url
    async with httpx.AsyncClient(timeout=timeout) as client:
        for _ in range(MAX_REDIRECTS + 1):
            validate_fetch_url(current, allowed_hosts)
            async with client.stream("GET", current) as resp:
                if resp.is_redirect:
                    current = _next_redirect(resp, current)
                    continue
                resp.raise_for_status()
                chunks: list[bytes] = []
                total = 0
                async for chunk in resp.aiter_bytes(_CHUNK_SIZE):
                    total += len(chunk)
                    if total > max_bytes:
                        raise FetchError(
                            f"Response exceeds max size ({max_bytes} bytes)"
                        )
                    chunks.append(chunk)
                return b"".join(chunks)
    raise FetchError(f"Too many redirects (>{MAX_REDIRECTS})")


def download_to_file(
    url: str,
    dest: Path,
    *,
    max_bytes: int,
    timeout: float,
    allowed_hosts: list[str] | None = None,
) -> None:
    """Stream a URL to ``dest``, following bounded redirects with a size cap.

    The caller is responsible for writing to a temporary path and renaming,
    so a mid-download failure cannot leave a truncated file in the cache.
    """
    current = url
    with httpx.Client(timeout=timeout) as client:
        for _ in range(MAX_REDIRECTS + 1):
            validate_fetch_url(current, allowed_hosts)
            with client.stream("GET", current) as resp:
                if resp.is_redirect:
                    current = _next_redirect(resp, current)
                    continue
                resp.raise_for_status()
                total = 0
                with open(dest, "wb") as f:
                    for chunk in resp.iter_bytes(_CHUNK_SIZE):
                        total += len(chunk)
                        if total > max_bytes:
                            raise FetchError(
                                f"Model exceeds max size ({max_bytes} bytes)"
                            )
                        f.write(chunk)
                return
    raise FetchError(f"Too many redirects (>{MAX_REDIRECTS})")
