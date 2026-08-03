"""add encrypted per-user cloud credentials

Revision ID: a2c4e6f8b0d2
Revises: 0a1b2c3d4e5f
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a2c4e6f8b0d2"
down_revision: str | None = "0a1b2c3d4e5f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "user_cloud_credentials" in inspector.get_table_names():
        return
    op.create_table(
        "user_cloud_credentials",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("access_key_encrypted", sa.String(length=2048), nullable=False),
        sa.Column("secret_key_encrypted", sa.String(length=2048), nullable=False),
        sa.Column("obs_url", sa.String(length=1024), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id"),
    )
    op.create_index(
        op.f("ix_user_cloud_credentials_user_id"),
        "user_cloud_credentials",
        ["user_id"],
        unique=True,
    )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "user_cloud_credentials" not in inspector.get_table_names():
        return
    op.drop_index(
        op.f("ix_user_cloud_credentials_user_id"),
        table_name="user_cloud_credentials",
    )
    op.drop_table("user_cloud_credentials")
