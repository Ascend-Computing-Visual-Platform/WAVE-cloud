"""add persistent training experiment metadata and OBS statistics"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "9b7c6d5e4f3a"
down_revision: Union[str, None] = "f1a2b3c4d5e6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("training_jobs") as batch_op:
        batch_op.add_column(sa.Column("experiment_id", sa.String(128), nullable=True))
        batch_op.add_column(sa.Column("release_id", sa.String(128), nullable=True))
        batch_op.add_column(
            sa.Column("stats_storage_key", sa.String(1024), nullable=True)
        )
        batch_op.add_column(
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.add_column(
            sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.add_column(sa.Column("queue_duration_ms", sa.Integer(), nullable=True))
        batch_op.add_column(
            sa.Column("training_duration_ms", sa.Integer(), nullable=True)
        )
        batch_op.add_column(sa.Column("total_duration_ms", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("stats_upload_error", sa.Text(), nullable=True))
        batch_op.create_index("ix_training_jobs_experiment_id", ["experiment_id"])
        batch_op.create_index("ix_training_jobs_release_id", ["release_id"])


def downgrade() -> None:
    with op.batch_alter_table("training_jobs") as batch_op:
        batch_op.drop_index("ix_training_jobs_release_id")
        batch_op.drop_index("ix_training_jobs_experiment_id")
        batch_op.drop_column("stats_upload_error")
        batch_op.drop_column("total_duration_ms")
        batch_op.drop_column("training_duration_ms")
        batch_op.drop_column("queue_duration_ms")
        batch_op.drop_column("finished_at")
        batch_op.drop_column("started_at")
        batch_op.drop_column("stats_storage_key")
        batch_op.drop_column("release_id")
        batch_op.drop_column("experiment_id")
