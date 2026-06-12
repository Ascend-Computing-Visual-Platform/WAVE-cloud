import os
import sys

import paramiko


def main() -> int:
    password = os.environ.get("ATLAS_PWD")
    if not password:
        print("ATLAS_PWD is not set", file=sys.stderr)
        return 2
    if len(sys.argv) != 3:
        print("usage: atlas_get.py REMOTE_PATH LOCAL_PATH", file=sys.stderr)
        return 2

    remote_path, local_path = sys.argv[1], sys.argv[2]
    os.makedirs(os.path.dirname(local_path), exist_ok=True)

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
        sftp.get(remote_path, local_path)
        sftp.close()
        print(local_path)
        return 0
    finally:
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
