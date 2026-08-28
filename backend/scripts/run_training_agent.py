"""Run the authenticated local GPU Training Agent as a standalone process."""

from __future__ import annotations

import argparse
import signal
import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.tasks.training_agent_worker import (  # noqa: E402
    TrainingAgentWorker,
    collect_local_training_capabilities,
)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api-base", default="http://127.0.0.1:5000")
    parser.add_argument("--poll-seconds", type=float, default=2.0)
    parser.add_argument("--runner-id", default="local-rtx4050")
    parser.add_argument(
        "--check",
        action="store_true",
        help="check the local GPU training environment without starting the agent",
    )
    args = parser.parse_args()

    if args.check:
        import json

        capabilities = collect_local_training_capabilities()
        print(json.dumps(capabilities, ensure_ascii=False, indent=2))
        return 0 if capabilities.get("ready") else 1

    stopped = threading.Event()

    def stop(_signum: int, _frame: object) -> None:
        stopped.set()

    signal.signal(signal.SIGINT, stop)
    signal.signal(signal.SIGTERM, stop)

    worker = TrainingAgentWorker(
        api_base=args.api_base,
        poll_seconds=args.poll_seconds,
        runner_id=args.runner_id,
    )
    worker.start()
    try:
        while not stopped.wait(1.0):
            pass
    finally:
        worker.stop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
