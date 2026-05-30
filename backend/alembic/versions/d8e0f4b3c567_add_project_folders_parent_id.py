"""add project_folders parent_id column

Revision ID: d8e0f4b3c567
Revises: c7d9e3a2b456
Create Date: 2026-05-30 12:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d8e0f4b3c567"
down_revision: Union[str, None] = "c7d9e3a2b456"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "project_folders",
        sa.Column("parent_id", sa.Integer(), nullable=True),
    )
    op.create_index(
        "ix_project_folders_parent_id",
        "project_folders",
        ["parent_id"],
    )
    op.create_foreign_key(
        "fk_project_folders_parent_id",
        "project_folders",
        "project_folders",
        ["parent_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_project_folders_parent_id", "project_folders", type_="foreignkey"
    )
    op.drop_index("ix_project_folders_parent_id", table_name="project_folders")
    op.drop_column("project_folders", "parent_id")
