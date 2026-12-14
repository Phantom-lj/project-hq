"""Add opt-in workspace AI settings and encrypted credentials."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "workspace_ai_settings",
        sa.Column("workspace_id", sa.String(36), sa.ForeignKey("workspaces.id"), primary_key=True),
        sa.Column("default_provider", sa.String(10), nullable=False),
        sa.Column("external_enabled", sa.Boolean(), nullable=False),
    )
    op.create_table(
        "workspace_ai_providers",
        sa.Column("workspace_id", sa.String(36), sa.ForeignKey("workspace_ai_settings.workspace_id"), primary_key=True),
        sa.Column("provider", sa.String(10), primary_key=True),
        sa.Column("model", sa.String(128), nullable=False),
        sa.Column("encrypted_key", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("workspace_ai_providers")
    op.drop_table("workspace_ai_settings")
