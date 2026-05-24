"""merge workspace team project heads

Revision ID: 1d15a9e22d31
Revises: a1b2c3d4e5f6, fde362645340
Create Date: 2026-05-24 17:47:06.512821

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '1d15a9e22d31'
down_revision: Union[str, None] = ('a1b2c3d4e5f6', 'fde362645340')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
