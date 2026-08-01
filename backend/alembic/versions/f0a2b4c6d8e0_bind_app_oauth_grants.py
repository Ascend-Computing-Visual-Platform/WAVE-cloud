"""bind App OAuth grants to a client-held verifier

Revision ID: f0a2b4c6d8e0
Revises: e9f1a2b3c4d5
Create Date: 2026-08-01
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = "f0a2b4c6d8e0"
down_revision: str | None = "e9f1a2b3c4d5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "oauth_login_flows",
        sa.Column("client_binding_hash", sa.String(length=64), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("oauth_login_flows", "client_binding_hash")
