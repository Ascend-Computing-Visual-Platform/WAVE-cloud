import os
import sys

from atlas_ssh import connect


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: atlas_get.py REMOTE_PATH LOCAL_PATH", file=sys.stderr)
        return 2

    remote_path, local_path = sys.argv[1], sys.argv[2]
    os.makedirs(os.path.dirname(local_path), exist_ok=True)

    client = connect(timeout=60)
    try:
        sftp = client.open_sftp()
        sftp.get(remote_path, local_path)
        sftp.close()
        print(local_path)
        return 0
    finally:
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
