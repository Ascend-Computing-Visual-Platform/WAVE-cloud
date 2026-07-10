"""示例：训练 Agent 向云端上报指标与日志。

用法（需已配置 JOB_AGENT_SECRET 且存在 job_id）::

    export JOB_AGENT_SECRET=your-secret
    python backend/scripts/agent_ingest_demo.py \\
        --base http://127.0.0.1:5000 \\
        --steps 5

未传 --job-id 时，脚本会通过 /api/jobs/agent/claim 自动领取下一条 queued 任务。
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
    parser.add_argument("--job-id")
    parser.add_argument("--mode", default="local")
    parser.add_argument("--runner-id", default=f"demo-agent-{os.getpid()}")
    parser.add_argument("--steps", type=int, default=5)
    parser.add_argument("--fail-at", type=int, default=0)
    args = parser.parse_args()

    secret = os.environ.get("JOB_AGENT_SECRET", "").strip()
    if not secret:
        print("请设置环境变量 JOB_AGENT_SECRET", file=sys.stderr)
        return 1

    headers = {"X-Agent-Token": secret, "Content-Type": "application/json"}
    base = args.base.rstrip("/")
    job_id = args.job_id
    last_metrics: dict[str, float] | None = None

    with httpx.Client(timeout=30.0) as client:
        if not job_id:
            claimed = client.post(
                f"{base}/api/jobs/agent/claim",
                headers=headers,
                json={"mode": args.mode, "runner_id": args.runner_id},
            )
            claimed.raise_for_status()
            data = claimed.json()["data"]
            if not data["claimed"]:
                print("没有可领取的 queued 任务", file=sys.stderr)
                return 2
            job_id = data["job"]["id"]
            print(f"claimed job {job_id}")

        try:
            for step in range(1, args.steps + 1):
                if args.fail_at and step == args.fail_at:
                    raise RuntimeError(f"demo failure at step {step}")
                loss = max(0.05, 1.2 / step + 0.02 * (step % 3))
                last_metrics = {"epoch": float(step), "loss": loss, "lr": 1e-3}
                r = client.post(
                    f"{base}/api/jobs/{job_id}/metrics",
                    headers=headers,
                    json=last_metrics,
                )
                r.raise_for_status()
                client.post(
                    f"{base}/api/jobs/{job_id}/logs",
                    headers=headers,
                    json={"line": f"epoch={step} loss={loss:.4f}"},
                ).raise_for_status()
                print(f"step {step} ok loss={loss:.4f}")
                time.sleep(0.8)
            client.post(
                f"{base}/api/jobs/{job_id}/finish",
                headers=headers,
                json={
                    "status": "succeeded",
                    "runner_id": args.runner_id,
                    "message": f"[agent] demo 训练完成 steps={args.steps}",
                    "metrics": last_metrics or {},
                },
            ).raise_for_status()
        except Exception as exc:
            client.post(
                f"{base}/api/jobs/{job_id}/finish",
                headers=headers,
                json={
                    "status": "failed",
                    "runner_id": args.runner_id,
                    "message": "[agent] demo 训练失败",
                    "error": str(exc),
                    "metrics": last_metrics or {},
                },
            ).raise_for_status()
            print(f"demo failed: {exc}", file=sys.stderr)
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
