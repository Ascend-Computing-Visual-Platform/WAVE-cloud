"""add_agent_session_messages

Revision ID: a4b5c6d7e8f9
Revises: d67d040e8024
Create Date: 2026-07-12 14:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a4b5c6d7e8f9"
down_revision: Union[str, None] = "d67d040e8024"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("agent_sessions") as batch_op:
        batch_op.add_column(sa.Column("title", sa.String(256), nullable=True))
        batch_op.add_column(sa.Column("messages_json", sa.Text(), nullable=True))
    with op.batch_alter_table("agent_action_proposals") as batch_op:
        batch_op.add_column(sa.Column("command_id", sa.String(64), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("agent_action_proposals") as batch_op:
        batch_op.drop_column("command_id")
    with op.batch_alter_table("agent_sessions") as batch_op:
        batch_op.drop_column("messages_json")
        batch_op.drop_column("title")
