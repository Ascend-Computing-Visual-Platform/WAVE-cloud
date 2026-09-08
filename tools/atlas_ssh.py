import os
import sys
import tempfile

import paramiko


def connect(timeout: int = 60) -> paramiko.SSHClient:
    host = os.environ.get("ATLAS_HOST", "192.168.0.2")
    password = os.environ.get("ATLAS_PWD")
    default_key = os.path.join(tempfile.gettempdir(), "wave-atlas-runtime", "id_ed25519")
    key_path = os.environ.get("ATLAS_KEY") or (default_key if os.path.exists(default_key) else None)
    user = os.environ.get("ATLAS_USER") or ("HwHiAiUser" if key_path else "root")

    if not password and not key_path:
        print("ATLAS_PWD or ATLAS_KEY is not set", file=sys.stderr)
        raise SystemExit(2)

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

    connect_kwargs = {
        "hostname": host,
        "username": user,
        "timeout": timeout,
        "banner_timeout": timeout,
        "auth_timeout": timeout,
        "look_for_keys": False,
        "allow_agent": False,
    }
    if key_path:
        connect_kwargs["key_filename"] = key_path
    else:
        connect_kwargs["password"] = password

    client.connect(**connect_kwargs)
    return client
