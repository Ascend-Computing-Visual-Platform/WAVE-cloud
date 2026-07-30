"""Deny non-loopback networking inside WAVE-client training subprocesses."""

from __future__ import annotations

import ipaddress
import socket
from typing import Any

_ORIGINAL_CONNECT = socket.socket.connect
_ORIGINAL_CONNECT_EX = socket.socket.connect_ex
_ORIGINAL_CREATE_CONNECTION = socket.create_connection
_ORIGINAL_GETADDRINFO = socket.getaddrinfo
_ORIGINAL_GETHOSTBYNAME = socket.gethostbyname
_ORIGINAL_GETHOSTBYNAME_EX = socket.gethostbyname_ex


def _is_loopback_host(host: Any) -> bool:
    value = str(host).strip().strip("[]").lower()
    if value == "localhost":
        return True
    try:
        return ipaddress.ip_address(value).is_loopback
    except ValueError:
        return False


def _require_loopback(host: Any) -> None:
    if not _is_loopback_host(host):
        raise OSError("WAVE-client offline policy blocked non-loopback networking")


def _connect(sock: socket.socket, address: Any) -> Any:
    if isinstance(address, tuple) and address:
        _require_loopback(address[0])
    return _ORIGINAL_CONNECT(sock, address)


def _connect_ex(sock: socket.socket, address: Any) -> int:
    if isinstance(address, tuple) and address:
        _require_loopback(address[0])
    return _ORIGINAL_CONNECT_EX(sock, address)


def _create_connection(address: Any, *args: Any, **kwargs: Any) -> socket.socket:
    if isinstance(address, tuple) and address:
        _require_loopback(address[0])
    return _ORIGINAL_CREATE_CONNECTION(address, *args, **kwargs)


def _getaddrinfo(host: Any, *args: Any, **kwargs: Any) -> list[Any]:
    _require_loopback(host)
    return _ORIGINAL_GETADDRINFO(host, *args, **kwargs)


def _gethostbyname(host: Any) -> str:
    _require_loopback(host)
    return _ORIGINAL_GETHOSTBYNAME(host)


def _gethostbyname_ex(host: Any) -> tuple[str, list[str], list[str]]:
    _require_loopback(host)
    return _ORIGINAL_GETHOSTBYNAME_EX(host)


socket.socket.connect = _connect
socket.socket.connect_ex = _connect_ex
socket.create_connection = _create_connection
socket.getaddrinfo = _getaddrinfo
socket.gethostbyname = _gethostbyname
socket.gethostbyname_ex = _gethostbyname_ex
