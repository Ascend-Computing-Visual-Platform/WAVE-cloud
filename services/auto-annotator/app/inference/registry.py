from __future__ import annotations

import hashlib
import os
import threading
from collections import OrderedDict
from pathlib import Path

from app.config import Settings
from app.inference.base import InferenceBackend
from app.inference.yolo_backend import YOLOBackend
from app.net_guard import download_to_file

_cache: OrderedDict[str, InferenceBackend] = OrderedDict()
_lock = threading.Lock()
# One load lock per cache key. Concurrent first-requests for the same model
# serialise here, so only one of them builds a backend instead of each loading
# a private copy of the weights into VRAM. Bounded in practice: one lock per
# distinct model requested over the process lifetime.
_load_locks: dict[str, threading.Lock] = {}


def _cache_key(source: str, task: str, download_url: str | None = None) -> str:
    # Custom weights arrive as a download URL with no hub name, so the caller
    # falls back to the default source. Keying on the URL instead keeps distinct
    # models from sharing one cache slot — and from colliding with a real
    # request for that same hub model.
    if download_url:
        digest = hashlib.sha256(download_url.encode()).hexdigest()[:16]
        return f"url:{digest}::{task}"
    return f"{source}::{task}"


def _cache_get(key: str) -> InferenceBackend | None:
    with _lock:
        backend = _cache.get(key)
        if backend is not None:
            _cache.move_to_end(key)
        return backend


def _load_lock_for(key: str) -> threading.Lock:
    with _lock:
        lock = _load_locks.get(key)
        if lock is None:
            lock = threading.Lock()
            _load_locks[key] = lock
        return lock


def _store(key: str, backend: InferenceBackend, settings: Settings | None) -> None:
    with _lock:
        _cache[key] = backend
        _cache.move_to_end(key)
        # LRU eviction
        while len(_cache) > (settings.max_cached_models if settings else 3):
            _cache.popitem(last=False)


def get_or_load(
    source: str,
    task: str = "detect",
    *,
    device: str = "0",
    download_url: str | None = None,
    settings: Settings | None = None,
) -> InferenceBackend:
    key = _cache_key(source, task, download_url)

    # Fast path: a warm cache must not queue behind an in-flight load.
    backend = _cache_get(key)
    if backend is not None:
        return backend

    with _load_lock_for(key):
        # Another thread may have finished loading while we waited for the lock.
        backend = _cache_get(key)
        if backend is not None:
            return backend

        # Resolve source: download if URL provided. Held under the same
        # per-key lock so a URL is only downloaded once.
        resolved_source = source
        if download_url:
            resolved_source = _download_model(download_url, settings)

        backend = YOLOBackend(resolved_source, task=task, device=device)
        _store(key, backend, settings)

    return backend


def _download_model(url: str, settings: Settings | None) -> str:
    cache_dir = Path(settings.model_cache_dir if settings else "/models/cache")
    cache_dir.mkdir(parents=True, exist_ok=True)

    # Use URL hash as filename to avoid collisions
    url_hash = hashlib.sha256(url.encode()).hexdigest()[:16]
    dest = cache_dir / f"model_{url_hash}.pt"

    if dest.exists():
        return str(dest)

    max_bytes = settings.max_model_bytes if settings else 1024 * 1024 * 1024
    timeout = settings.request_timeout if settings else 120.0
    allowed_hosts = settings.allowed_host_list if settings else []

    # Download to a temp file and rename, so an interrupted download can never
    # leave a truncated .pt in the cache that a later request would load. The
    # temp name is unique per process/thread: concurrent loads of the same URL
    # (e.g. another worker sharing this cache dir) must not clobber each other's
    # partial file. The rename is atomic, so whichever finishes last wins.
    tmp = dest.with_name(f"{dest.name}.{os.getpid()}.{threading.get_ident()}.part")
    try:
        download_to_file(
            url,
            tmp,
            max_bytes=max_bytes,
            timeout=timeout,
            allowed_hosts=allowed_hosts,
        )
        os.replace(tmp, dest)
    finally:
        if tmp.exists():
            tmp.unlink(missing_ok=True)

    return str(dest)


def preload(
    source: str,
    task: str = "detect",
    *,
    device: str = "0",
    download_url: str | None = None,
    settings: Settings | None = None,
) -> InferenceBackend:
    return get_or_load(
        source, task, device=device, download_url=download_url, settings=settings
    )


def loaded_models() -> list[str]:
    with _lock:
        return [k.split("::")[0] for k in _cache]


def clear_cache() -> None:
    with _lock:
        _cache.clear()
