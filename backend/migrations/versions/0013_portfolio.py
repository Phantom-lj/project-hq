"""Add private project plan drafts and opt-in demo workspace markers."""

from alembic import op
import sqlalchemy as sa

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "demo_workspaces",
        sa.Column("account_id", sa.String(36), sa.ForeignKey("identity_accounts.id"), primary_key=True),
        sa.Column("workspace_id", sa.String(36), sa.ForeignKey("workspaces.id"), nullable=False, unique=True),
    )
    op.create_table(
        "project_plan_drafts",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("workspace_id", sa.String(36), sa.ForeignKey("workspaces.id"), nullable=True),
        sa.Column("account_id", sa.String(36), sa.ForeignKey("identity_accounts.id"), nullable=False),
        sa.Column("project", sa.JSON(), nullable=False),
        sa.Column("items", sa.JSON(), nullable=False),
        sa.Column("source", sa.String(160), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("project_id", sa.String(36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_project_plan_drafts_workspace_id", "project_plan_drafts", ["workspace_id"])


def downgrade() -> None:
    db = op.get_bind()
    for table in ("demo_workspaces", "project_plan_drafts"):
        if db.scalar(sa.text(f"SELECT 1 FROM {table} LIMIT 1")):
            raise RuntimeError("Downgrade would lose portfolio workspace or proposal metadata.")
    op.drop_table("project_plan_drafts")
    op.drop_table("demo_workspaces")
