"""add projects original_folder_path for trash folder restore

Revision ID: a1b2c3d4e5f6
Revises: a3b2c1d4e5f6, d8e0f4b3c567
Create Date: 2026-06-03 12:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = ("a3b2c1d4e5f6", "d8e0f4b3c567")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "projects",
        sa.Column("original_folder_path", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("projects", "original_folder_path")
