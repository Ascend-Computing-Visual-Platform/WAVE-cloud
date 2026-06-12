import os
import posixpath
import sys

import paramiko


def main() -> int:
    password = os.environ.get("ATLAS_PWD")
    if not password:
        print("ATLAS_PWD is not set", file=sys.stderr)
        return 2
    if len(sys.argv) != 3:
        print("usage: atlas_put.py LOCAL_PATH REMOTE_PATH", file=sys.stderr)
        return 2

    local_path, remote_path = sys.argv[1], sys.argv[2]
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        "192.168.0.2",
        username="root",
        password=password,
        timeout=10,
        banner_timeout=10,
        auth_timeout=10,
        look_for_keys=False,
        allow_agent=False,
    )
    try:
        parent = posixpath.dirname(remote_path)
        client.exec_command(f"mkdir -p {parent}")[1].channel.recv_exit_status()
        sftp = client.open_sftp()
        sftp.put(local_path, remote_path)
        sftp.close()
        print(remote_path)
        return 0
    finally:
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
