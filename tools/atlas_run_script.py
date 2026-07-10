import os
import posixpath
import sys
import time

from atlas_ssh import connect


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: atlas_run_script.py LOCAL_SCRIPT", file=sys.stderr)
        return 2

    local_script = sys.argv[1]
    remote_script = posixpath.join("/tmp", f"atlas_codex_{int(time.time())}.sh")

    client = connect(timeout=60)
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
