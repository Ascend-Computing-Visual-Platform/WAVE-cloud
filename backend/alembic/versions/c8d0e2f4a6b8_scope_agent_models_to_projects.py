"""scope Agent-visible models to WAVE projects

Revision ID: c8d0e2f4a6b8
Revises: b7c9d1e3f5a7
Create Date: 2026-07-29
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = "c8d0e2f4a6b8"
down_revision: str | None = "b7c9d1e3f5a7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("model_files") as batch_op:
        batch_op.add_column(
            sa.Column("wave_project_id", sa.Integer(), nullable=True)
        )
        batch_op.create_foreign_key(
            "fk_model_files_wave_project_id",
            "projects",
            ["wave_project_id"],
            ["id"],
        )
        batch_op.create_index(
            "ix_model_files_wave_project_id",
            ["wave_project_id"],
            unique=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("model_files") as batch_op:
        batch_op.drop_constraint(
            "fk_model_files_wave_project_id",
            type_="foreignkey",
        )
        batch_op.drop_index("ix_model_files_wave_project_id")
        batch_op.drop_column("wave_project_id")
