"""add resource_files table

Revision ID: e4f5a6b7c8d9
Revises: d67d040e8024
Create Date: 2026-07-13 15:30:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "e4f5a6b7c8d9"
down_revision: Union[str, None] = "d67d040e8024"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "resource_files",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("resource_type", sa.String(length=32), nullable=False),
        sa.Column("resource_id", sa.String(length=128), nullable=False),
        sa.Column("storage_backend", sa.String(length=32), nullable=False),
        sa.Column("storage_key", sa.String(length=1024), nullable=False),
        sa.Column("filename", sa.String(length=512), nullable=True),
        sa.Column("content_type", sa.String(length=128), nullable=True),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_resource_files_owner_id", "resource_files", ["owner_id"])
    op.create_index(
        "ix_resource_files_resource_type", "resource_files", ["resource_type"]
    )
    op.create_index("ix_resource_files_resource_id", "resource_files", ["resource_id"])
    op.create_index("ix_resource_files_storage_key", "resource_files", ["storage_key"])


def downgrade() -> None:
    op.drop_index("ix_resource_files_storage_key", table_name="resource_files")
    op.drop_index("ix_resource_files_resource_id", table_name="resource_files")
    op.drop_index("ix_resource_files_resource_type", table_name="resource_files")
    op.drop_index("ix_resource_files_owner_id", table_name="resource_files")
    op.drop_table("resource_files")
