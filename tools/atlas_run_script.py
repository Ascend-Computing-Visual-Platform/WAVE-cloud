import os
import posixpath
import sys
import time

import paramiko


def main() -> int:
    password = os.environ.get("ATLAS_PWD")
    if not password:
        print("ATLAS_PWD is not set", file=sys.stderr)
        return 2
    if len(sys.argv) != 2:
        print("usage: atlas_run_script.py LOCAL_SCRIPT", file=sys.stderr)
        return 2

    local_script = sys.argv[1]
    remote_script = posixpath.join("/tmp", f"atlas_codex_{int(time.time())}.sh")

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        "192.168.0.2",
        username="root",
        password=password,
        timeout=60,
        banner_timeout=60,
        auth_timeout=60,
        look_for_keys=False,
        allow_agent=False,
    )
    try:
        sftp = client.open_sftp()
        sftp.put(local_script, remote_script)
        sftp.chmod(remote_script, 0o700)
        sftp.close()

        _, stdout, stderr = client.exec_command(f"bash {remote_script}", timeout=3600)
        out = stdout.read().decode(errors="replace")
        err = stderr.read().decode(errors="replace")
        if out:
            print(out, end="")
        if err:
            print(err, end="", file=sys.stderr)
        return stdout.channel.recv_exit_status()
    finally:
        client.exec_command(f"rm -f {remote_script}")
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
