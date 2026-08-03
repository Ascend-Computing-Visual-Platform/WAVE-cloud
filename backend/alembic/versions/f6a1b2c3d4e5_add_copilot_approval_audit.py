"""add copilot approval audit fields

Revision ID: f6a1b2c3d4e5
Revises: a4b5c6d7e8f9, e4f5a6b7c8d9
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "f6a1b2c3d4e5"
down_revision: Union[str, tuple[str, str], None] = ("a4b5c6d7e8f9", "e4f5a6b7c8d9")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "copilot_pending_actions",
        sa.Column("approved_by_user_id", sa.Integer(), nullable=True),
    )
    op.add_column(
        "copilot_pending_actions",
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_copilot_pending_actions_approved_by_user_id_users",
        "copilot_pending_actions",
        "users",
        ["approved_by_user_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_copilot_pending_actions_approved_by_user_id_users",
        "copilot_pending_actions",
        type_="foreignkey",
    )
    op.drop_column("copilot_pending_actions", "decided_at")
    op.drop_column("copilot_pending_actions", "approved_by_user_id")
