"""merge the workspace data-source and training-experiment migration heads

Revision ID: d4e5f6a7b8c9
Revises: c0ffee789abc, 9b7c6d5e4f3a
Create Date: 2026-11-19
"""

from collections.abc import Sequence


revision: str = "d4e5f6a7b8c9"
down_revision: tuple[str, str] = ("c0ffee789abc", "9b7c6d5e4f3a")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Merge the two existing heads without changing the schema."""


def downgrade() -> None:
    """Restore the two-head graph when this merge revision is reverted."""
