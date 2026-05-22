"""Copilot allowlisted script — print plan summary to stdout."""

from __future__ import annotations

import argparse
import json
import sys


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--message", default="")
    parser.add_argument("--config-json", default="{}")
    args = parser.parse_args()
    try:
        cfg = json.loads(args.config_json)
    except json.JSONDecodeError:
        cfg = {}
    out = {"message": args.message, "pipeline_keys": list(cfg.keys())}
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
