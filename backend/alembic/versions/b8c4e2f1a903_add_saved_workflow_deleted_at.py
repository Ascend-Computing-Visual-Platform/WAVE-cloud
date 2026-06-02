"""add saved_workflows deleted_at for soft delete

Revision ID: b8c4e2f1a903
Revises: fde362645340
Create Date: 2026-05-25 10:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b8c4e2f1a903"
down_revision: Union[str, None] = "fde362645340"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "saved_workflows",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_saved_workflows_deleted_at",
        "saved_workflows",
        ["deleted_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_saved_workflows_deleted_at", table_name="saved_workflows")
    op.drop_column("saved_workflows", "deleted_at")
