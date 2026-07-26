"""add persistent deployment services and API keys

Revision ID: f1a2b3c4d5e6
Revises: a4b5c6d7e8f9, e4f5a6b7c8d9
Create Date: 2026-07-23
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = "f1a2b3c4d5e6"
down_revision: tuple[str, str] = ("a4b5c6d7e8f9", "e4f5a6b7c8d9")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "deployment_services",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("model_id", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=256), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("endpoint_path", sa.String(length=512), nullable=False),
        sa.Column("runtime", sa.String(length=32), nullable=False),
        sa.Column("confidence_threshold", sa.Float(), nullable=False),
        sa.Column("request_count", sa.Integer(), nullable=False),
        sa.Column("last_request_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("stopped_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["model_id"], ["model_files.id"]),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("endpoint_path"),
    )
    op.create_index(
        "ix_deployment_services_model_id", "deployment_services", ["model_id"]
    )
    op.create_index(
        "ix_deployment_services_owner_id", "deployment_services", ["owner_id"]
    )
    op.create_index("ix_deployment_services_status", "deployment_services", ["status"])

    op.create_table(
        "deployment_api_keys",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("service_id", sa.String(length=64), nullable=True),
        sa.Column("label", sa.String(length=128), nullable=False),
        sa.Column("key_prefix", sa.String(length=32), nullable=False),
        sa.Column("key_hash", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["service_id"], ["deployment_services.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("key_hash"),
    )
    op.create_index(
        "ix_deployment_api_keys_key_prefix",
        "deployment_api_keys",
        ["key_prefix"],
    )
    op.create_index(
        "ix_deployment_api_keys_owner_id", "deployment_api_keys", ["owner_id"]
    )
    op.create_index(
        "ix_deployment_api_keys_service_id", "deployment_api_keys", ["service_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_deployment_api_keys_service_id", table_name="deployment_api_keys")
    op.drop_index("ix_deployment_api_keys_owner_id", table_name="deployment_api_keys")
    op.drop_index("ix_deployment_api_keys_key_prefix", table_name="deployment_api_keys")
    op.drop_table("deployment_api_keys")
    op.drop_index("ix_deployment_services_status", table_name="deployment_services")
    op.drop_index("ix_deployment_services_owner_id", table_name="deployment_services")
    op.drop_index("ix_deployment_services_model_id", table_name="deployment_services")
    op.drop_table("deployment_services")
