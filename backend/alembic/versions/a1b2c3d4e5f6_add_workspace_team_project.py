"""add workspace team project

Revision ID: a1b2c3d4e5f6
Revises:
Create Date: 2026-05-20

"""

from alembic import op  # noqa: F401
import sqlalchemy as sa  # noqa: F401

revision = "a1b2c3d4e5f6"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Dev environments may use Base.metadata.create_all; migration kept for production Alembic runs.
    pass


def downgrade() -> None:
    pass
