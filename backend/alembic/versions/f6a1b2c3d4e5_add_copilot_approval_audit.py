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
    with op.batch_alter_table("copilot_pending_actions") as batch_op:
        batch_op.add_column(sa.Column("approved_by_user_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.create_foreign_key(
            "fk_copilot_pending_actions_approved_by_user_id_users",
            "users",
            ["approved_by_user_id"],
            ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("copilot_pending_actions") as batch_op:
        batch_op.drop_constraint(
            "fk_copilot_pending_actions_approved_by_user_id_users", type_="foreignkey"
        )
        batch_op.drop_column("decided_at")
        batch_op.drop_column("approved_by_user_id")
