"""Store private, project-scoped Copilot threads and chat turns."""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "copilot_threads",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("workspace_id", sa.String(36), sa.ForeignKey("workspaces.id"), nullable=False),
        sa.Column("project_id", sa.String(36), sa.ForeignKey("projects.id", ondelete="CASCADE"), nullable=False),
        sa.Column("account_id", sa.String(36), sa.ForeignKey("identity_accounts.id"), nullable=False),
        sa.Column("provider", sa.String(10), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_copilot_threads_workspace_id", "copilot_threads", ["workspace_id"])
    op.create_index("ix_copilot_threads_project_id", "copilot_threads", ["project_id"])
    op.create_table(
        "copilot_turns",
        sa.Column("thread_id", sa.String(36), sa.ForeignKey("copilot_threads.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("number", sa.Integer(), primary_key=True),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("answer", sa.Text(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("copilot_turns")
    op.drop_table("copilot_threads")
