"""add project_folders slug column

Revision ID: c7d9e3a2b456
Revises: b8c4e2f1a903
Create Date: 2026-05-30 03:50:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c7d9e3a2b456"
down_revision: Union[str, None] = "b8c4e2f1a903"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "project_folders",
        sa.Column("slug", sa.String(32), nullable=True),
    )
    op.create_index(
        "ix_project_folders_slug",
        "project_folders",
        ["slug"],
        unique=True,
    )
    op.create_unique_constraint(
        "uq_project_folder_workspace_slug",
        "project_folders",
        ["workspace_id", "slug"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_project_folder_workspace_slug", "project_folders", type_="unique"
    )
    op.drop_index("ix_project_folders_slug", table_name="project_folders")
    op.drop_column("project_folders", "slug")
