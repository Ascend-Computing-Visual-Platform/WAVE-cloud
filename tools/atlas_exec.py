import os
import sys

from atlas_ssh import connect


def main() -> int:
    command = sys.argv[1] if len(sys.argv) > 1 else "true"
    command_timeout = int(os.environ.get("ATLAS_CMD_TIMEOUT", "120"))
    client = connect(timeout=60)
    try:
        _, stdout, stderr = client.exec_command(command, timeout=command_timeout)
        out = stdout.read().decode(errors="replace")
        err = stderr.read().decode(errors="replace")
        if out:
            print(out, end="")
        if err:
            print(err, end="", file=sys.stderr)
        return stdout.channel.recv_exit_status()
    finally:
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
