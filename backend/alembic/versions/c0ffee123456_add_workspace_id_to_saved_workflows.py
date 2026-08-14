"""add_workspace_id_to_saved_workflows

Revision ID: c0ffee123456
Revises: 0a1b2c3d4e5f
Create Date: 2026-08-12 10:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c0ffee123456"
down_revision: Union[str, None] = "0a1b2c3d4e5f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("saved_workflows") as batch_op:
        batch_op.add_column(sa.Column("workspace_id", sa.Integer(), nullable=True))
        batch_op.create_index("ix_saved_workflows_workspace_id", ["workspace_id"])
        batch_op.create_foreign_key(
            "fk_saved_workflows_workspace_id_workspaces",
            "workspaces",
            ["workspace_id"],
            ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("saved_workflows") as batch_op:
        batch_op.drop_constraint(
            "fk_saved_workflows_workspace_id_workspaces", type_="foreignkey"
        )
        batch_op.drop_index("ix_saved_workflows_workspace_id")
        batch_op.drop_column("workspace_id")
