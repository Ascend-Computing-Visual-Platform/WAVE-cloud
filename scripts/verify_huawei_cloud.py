from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "backend"))

from app.config import get_settings  # noqa: E402
from app.services.huawei_cce import (  # noqa: E402
    HuaweiCceClient,
    HuaweiCceError,
    cce_readiness,
)
from app.services.obs import ObsCredentials, UserObsClient  # noqa: E402


def _obs_check() -> dict[str, Any]:
    settings = get_settings()
    required = {
        "HW_AK": settings.hw_ak,
        "HW_SK": settings.hw_sk,
        "OBS_URL": settings.obs_url,
    }
    missing = [
        name for name, value in required.items() if not (value or "").strip()
    ]
    if missing:
        return {
            "configured": False,
            "reachable": None,
            "missing": missing,
        }
    credentials = ObsCredentials(
        access_key=settings.hw_ak or "",
        secret_key=settings.hw_sk or "",
        obs_url=settings.obs_url or "",
    )
    try:
        return UserObsClient(credentials).verify_access()
    except (RuntimeError, ImportError) as exc:
        return {
            "configured": True,
            "reachable": False,
            "error": str(exc),
        }


def _cce_check() -> dict[str, Any]:
    readiness = cce_readiness()
    if not readiness["configured"]:
        return readiness
    try:
        return HuaweiCceClient().verify_cluster()
    except HuaweiCceError as exc:
        return {
            **readiness,
            "reachable": False,
            "error": str(exc),
        }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Verify Huawei OBS and CCE without printing credentials."
    )
    parser.add_argument(
        "--service",
        choices=("all", "obs", "cce"),
        default="all",
    )
    parser.add_argument(
        "--require-live",
        action="store_true",
        help=(
            "Exit non-zero unless every selected service is configured "
            "and reachable."
        ),
    )
    args = parser.parse_args()

    result: dict[str, Any] = {}
    if args.service in ("all", "obs"):
        result["obs"] = _obs_check()
    if args.service in ("all", "cce"):
        result["cce"] = _cce_check()
    print(json.dumps(result, ensure_ascii=False, indent=2))

    if args.require_live and any(
        not status.get("configured") or status.get("reachable") is not True
        for status in result.values()
    ):
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
