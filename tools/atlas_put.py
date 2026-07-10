import os
import posixpath
import sys

from atlas_ssh import connect


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: atlas_put.py LOCAL_PATH REMOTE_PATH", file=sys.stderr)
        return 2

    local_path, remote_path = sys.argv[1], sys.argv[2]
    client = connect(timeout=10)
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
