"""add_folder_id_to_saved_workflows

Revision ID: d67d040e8024
Revises: b2c3d4e5f6a1
Create Date: 2026-07-05 10:21:38.160101

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd67d040e8024'
down_revision: Union[str, None] = 'b2c3d4e5f6a1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("saved_workflows") as batch_op:
        batch_op.add_column(
            sa.Column("folder_id", sa.Integer(), nullable=True)
        )
        batch_op.create_index(
            "ix_saved_workflows_folder_id", ["folder_id"]
        )
        batch_op.create_foreign_key(
            "fk_saved_workflows_folder_id_folders",
            "project_folders",
            ["folder_id"],
            ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("saved_workflows") as batch_op:
        batch_op.drop_constraint(
            "fk_saved_workflows_folder_id_folders", type_="foreignkey"
        )
        batch_op.drop_index("ix_saved_workflows_folder_id")
        batch_op.drop_column("folder_id")
