"""Migration script: add oauth_accounts table and email/avatar_url to users.

Run: python backend/scripts/migrate_add_oauth.py
"""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path


def _db_path() -> Path:
    """Default SQLite path used by the app."""
    return Path(__file__).resolve().parent.parent / "data" / "app.db"


def migrate(db_path: Path) -> None:
    if not db_path.exists():
        print(
            f"Database not found at {db_path}, "
            "nothing to migrate (create_all will handle it)."
        )
        return

    conn = sqlite3.connect(str(db_path))
    cur = conn.cursor()

    # Check existing columns in users table
    cur.execute("PRAGMA table_info(users)")
    columns = {row[1] for row in cur.fetchall()}

    # Add email column if missing
    if "email" not in columns:
        print("Adding 'email' column to users table...")
        cur.execute("ALTER TABLE users ADD COLUMN email VARCHAR(256)")
        cur.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users(email)")

    # Add avatar_url column if missing
    if "avatar_url" not in columns:
        print("Adding 'avatar_url' column to users table...")
        cur.execute("ALTER TABLE users ADD COLUMN avatar_url VARCHAR(1024)")

    # Create oauth_accounts table if not exists
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS oauth_accounts (
            id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            provider VARCHAR(32) NOT NULL,
            provider_user_id VARCHAR(256) NOT NULL,
            email VARCHAR(256),
            display_name VARCHAR(256),
            avatar_url VARCHAR(1024),
            created_at DATETIME DEFAULT (datetime('now')),
            CONSTRAINT uq_oauth_provider_user UNIQUE (provider, provider_user_id),
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
        """
    )
    cur.execute(
        "CREATE INDEX IF NOT EXISTS ix_oauth_accounts_user_id ON oauth_accounts(user_id)"
    )

    # Migrate existing iam_sub data into oauth_accounts
    cur.execute("SELECT id, iam_sub, display_name FROM users WHERE iam_sub IS NOT NULL")
    rows = cur.fetchall()
    migrated = 0
    for user_id, iam_sub, display_name in rows:
        # Check if already migrated
        cur.execute(
            "SELECT 1 FROM oauth_accounts WHERE provider = 'huawei_iam' AND provider_user_id = ?",
            (iam_sub,),
        )
        if cur.fetchone():
            continue
        cur.execute(
            """
            INSERT INTO oauth_accounts
                (user_id, provider, provider_user_id, display_name)
            VALUES (?, 'huawei_iam', ?, ?)
            """,
            (user_id, iam_sub, display_name),
        )
        migrated += 1

    conn.commit()
    conn.close()
    print(
        f"Migration complete. Migrated {migrated} existing IAM users to oauth_accounts."
    )


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else _db_path()
    migrate(path)
