"""Remote GPU execution via SSH — runs docker on a remote server.

Supports:
- ssh_gpu: SSH into a self-managed GPU server, run docker, stream logs
- Future: huawei_modelarts, aliyun_pai via cloud APIs
"""

from __future__ import annotations

import os
import shlex
import subprocess
import threading
from typing import Any

from app.config import get_settings


def _ssh_base_args() -> list[str]:
    """Build SSH base arguments from settings."""
    s = get_settings()
    host = s.wave_ssh_host
    if not host:
        raise RuntimeError("WAVE_SSH_HOST not configured")

    args = ["ssh"]
    key_path = s.wave_ssh_key_path
    if key_path:
        args.extend(["-i", os.path.expanduser(key_path)])
    args.extend(
        [
            "-p",
            str(s.wave_ssh_port),
            "-o",
            "StrictHostKeyChecking=accept-new",
            "-o",
            "ConnectTimeout=10",
            f"{s.wave_ssh_user}@{host}" if s.wave_ssh_user else host,
        ]
    )
    return args


def _scp_base_args() -> list[str]:
    """Build SCP base arguments from settings."""
    s = get_settings()
    key_path = s.wave_ssh_key_path
    args = ["scp", "-r"]
    if key_path:
        args.extend(["-i", os.path.expanduser(key_path)])
    args.extend(
        [
            "-P",
            str(s.wave_ssh_port),
            "-o",
            "StrictHostKeyChecking=accept-new",
            "-o",
            "ConnectTimeout=10",
        ]
    )
    return args


def remote_docker_exec(
    *,
    dataset_path: str,
    output_dir: str,
    train_args: list[str],
    job_id: str,
    callback: Any = None,
) -> subprocess.Popen:
    """Execute docker training on the remote SSH server.

    Steps:
    1. SSH: mkdir -p on remote for output
    2. SSH: docker run wave-trainer:latest with bind mounts
    3. Stream stdout/stderr back via Popen pipe
    4. Call callback(job_id, exit_code) on completion

    The remote server must have:
    - Docker installed
    - wave-trainer:latest image built (or auto-pulled)
    - The dataset accessible at dataset_path (NFS mount or pre-copied)
    """
    s = get_settings()
    remote_root = s.wave_ssh_remote_root
    remote_output = f"{remote_root}/trainings/{job_id}"

    # Build the remote docker command
    cli_str = " ".join(shlex.quote(a) for a in train_args)

    docker_cmd = (
        f"mkdir -p {shlex.quote(remote_output)} && "
        f"docker run --rm --gpus all "
        f"--name wave-train-{job_id[:12]} "
        f"--mount type=bind,source={shlex.quote(dataset_path)},target=/workspace/dataset,readonly "
        f"--mount type=bind,source={shlex.quote(remote_output)},target=/workspace/artifacts "
        f"wave-trainer:latest "
        f"{cli_str}"
    )

    ssh_args = _ssh_base_args() + [docker_cmd]

    cmd_display = " ".join(ssh_args[:-1]) + f" '{docker_cmd[:120]}...'"

    proc = subprocess.Popen(
        ssh_args,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        start_new_session=True,
    )

    # Stream output to a local log file
    os.makedirs(output_dir, exist_ok=True)
    log_path = os.path.join(output_dir, "train.log")

    def _stream_and_track():
        with open(log_path, "w") as log:
            log.write(f"[JOB:{job_id}] remote PID={proc.pid}\n")
            log.write(f"[JOB:{job_id}] cmd={cmd_display}\n")
            log.write(f"[JOB:{job_id}] remote_output={remote_output}\n\n")

            for line in proc.stdout:  # type: ignore[union-attr]
                log.write(line)
                log.flush()

        exit_code = proc.wait()
        with open(log_path, "a") as log:
            log.write(f"\n[JOB:{job_id}] exit_code={exit_code}\n")

        # Fetch train_summary.json back from remote
        try:
            scp_args = _scp_base_args() + [
                (
                    f"{s.wave_ssh_user}@{s.wave_ssh_host}:{remote_output}/train_summary.json"
                    if s.wave_ssh_user
                    else f"{s.wave_ssh_host}:{remote_output}/train_summary.json"
                ),
                os.path.join(output_dir, "train_summary.json"),
            ]
            subprocess.run(scp_args, capture_output=True, timeout=30)
        except Exception:
            pass

        if callback:
            callback(job_id, exit_code)

    thread = threading.Thread(target=_stream_and_track, daemon=True)
    thread.start()

    return proc


def remote_check_connectivity() -> tuple[bool, str]:
    """Test SSH connectivity to the configured remote server."""
    try:
        ssh_args = _ssh_base_args() + ["echo ok"]
        result = subprocess.run(ssh_args, capture_output=True, text=True, timeout=15)
        if result.returncode == 0 and "ok" in result.stdout:
            return True, "connected"
        return False, result.stderr.strip() or f"exit {result.returncode}"
    except FileNotFoundError:
        return False, "ssh command not found"
    except Exception as exc:
        return False, str(exc)


def remote_docker_present() -> tuple[bool, str]:
    """Check if Docker is available on the remote server."""
    try:
        ssh_args = _ssh_base_args() + ["docker --version"]
        result = subprocess.run(ssh_args, capture_output=True, text=True, timeout=15)
        if result.returncode == 0:
            return True, result.stdout.strip()
        return False, result.stderr.strip()
    except Exception as exc:
        return False, str(exc)
