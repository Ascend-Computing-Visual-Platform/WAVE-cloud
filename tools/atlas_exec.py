import os
import sys

import paramiko


def main() -> int:
    password = os.environ.get("ATLAS_PWD")
    if not password:
        print("ATLAS_PWD is not set", file=sys.stderr)
        return 2

    command = sys.argv[1] if len(sys.argv) > 1 else "true"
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
        _, stdout, stderr = client.exec_command(command, timeout=120)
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
