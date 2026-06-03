"""add project_folders deleted_at and deleted_by columns

Revision ID: b2c3d4e5f6a1
Revises: a1b2c3d4e5f6
Create Date: 2026-06-03 12:30:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b2c3d4e5f6a1"
down_revision: Union[str, None] = "a1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "project_folders",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "project_folders",
        sa.Column("deleted_by", sa.Integer(), nullable=True),
    )
    op.create_index(
        "ix_project_folders_deleted_at",
        "project_folders",
        ["deleted_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_project_folders_deleted_at", table_name="project_folders")
    op.drop_column("project_folders", "deleted_by")
    op.drop_column("project_folders", "deleted_at")
