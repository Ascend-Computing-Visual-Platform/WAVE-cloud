"""示例：训练 Agent 向云端上报指标与日志。

用法（需已配置 JOB_AGENT_SECRET 且存在 job_id）::

    export JOB_AGENT_SECRET=your-secret
    python backend/scripts/agent_ingest_demo.py \\
        --base http://127.0.0.1:5000 \\
        --job-id <uuid> \\
        --steps 5

"""

from __future__ import annotations

import argparse
import os
import sys
import time

import httpx


def main() -> int:
    parser = argparse.ArgumentParser(description="Demo training agent ingest")
    parser.add_argument("--base", default="http://127.0.0.1:5000")
    parser.add_argument("--job-id", required=True)
    parser.add_argument("--steps", type=int, default=5)
    args = parser.parse_args()

    secret = os.environ.get("JOB_AGENT_SECRET", "").strip()
    if not secret:
        print("请设置环境变量 JOB_AGENT_SECRET", file=sys.stderr)
        return 1

    headers = {"X-Agent-Token": secret, "Content-Type": "application/json"}
    base = args.base.rstrip("/")

    with httpx.Client(timeout=30.0) as client:
        for step in range(1, args.steps + 1):
            loss = max(0.05, 1.2 / step + 0.02 * (step % 3))
            r = client.post(
                f"{base}/api/jobs/{args.job_id}/metrics",
                headers=headers,
                json={"epoch": float(step), "loss": loss, "lr": 1e-3},
            )
            r.raise_for_status()
            client.post(
                f"{base}/api/jobs/{args.job_id}/logs",
                headers=headers,
                json={"line": f"epoch={step} loss={loss:.4f}"},
            ).raise_for_status()
            print(f"step {step} ok loss={loss:.4f}")
            time.sleep(0.8)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
