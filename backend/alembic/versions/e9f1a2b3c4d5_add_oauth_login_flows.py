"""add short-lived OAuth login flows

Revision ID: e9f1a2b3c4d5
Revises: c8d0e2f4a6b8
Create Date: 2026-08-01
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = "e9f1a2b3c4d5"
down_revision: str | None = "c8d0e2f4a6b8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "oauth_login_flows",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("client_type", sa.String(length=16), nullable=False),
        sa.Column("state_hash", sa.String(length=64), nullable=False),
        sa.Column("code_verifier", sa.String(length=128), nullable=True),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("grant_hash", sa.String(length=64), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("authorized_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("grant_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("grant_consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("grant_hash"),
        sa.UniqueConstraint("state_hash"),
    )
    op.create_index("ix_oauth_login_flows_provider", "oauth_login_flows", ["provider"])
    op.create_index(
        "ix_oauth_login_flows_state_hash",
        "oauth_login_flows",
        ["state_hash"],
        unique=True,
    )
    op.create_index("ix_oauth_login_flows_user_id", "oauth_login_flows", ["user_id"])
    op.create_index(
        "ix_oauth_login_flows_grant_hash",
        "oauth_login_flows",
        ["grant_hash"],
        unique=True,
    )
    op.create_index(
        "ix_oauth_login_flows_expires_at", "oauth_login_flows", ["expires_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_oauth_login_flows_expires_at", table_name="oauth_login_flows")
    op.drop_index("ix_oauth_login_flows_grant_hash", table_name="oauth_login_flows")
    op.drop_index("ix_oauth_login_flows_user_id", table_name="oauth_login_flows")
    op.drop_index("ix_oauth_login_flows_state_hash", table_name="oauth_login_flows")
    op.drop_index("ix_oauth_login_flows_provider", table_name="oauth_login_flows")
    op.drop_table("oauth_login_flows")
