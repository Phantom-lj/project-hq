"""Add personal task assignments, subtasks, and checklist items."""

import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("assignee_account_id", sa.String(36)))
    op.add_column("tasks", sa.Column("parent_task_id", sa.String(36)))
    op.create_index("ix_tasks_workspace_assignee_account", "tasks", ["workspace_id", "assignee_account_id"])
    op.create_index("ix_tasks_parent_task_id", "tasks", ["parent_task_id"])
    op.create_table(
        "task_checklist_items",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("task_id", sa.String(36), sa.ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(220), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_task_checklist_items_task_id", "task_checklist_items", ["task_id"])


def downgrade() -> None:
    db = op.get_bind()
    if db.scalar(sa.text("SELECT 1 FROM task_checklist_items LIMIT 1")) or db.scalar(sa.text(
        "SELECT 1 FROM tasks WHERE parent_task_id IS NOT NULL OR assignee_account_id IS NOT NULL LIMIT 1"
    )):
        raise RuntimeError("Downgrade would lose task assignments, subtask links, or checklist items.")
    op.drop_table("task_checklist_items")
    op.drop_index("ix_tasks_parent_task_id", table_name="tasks")
    op.drop_index("ix_tasks_workspace_assignee_account", table_name="tasks")
    op.drop_column("tasks", "parent_task_id")
    op.drop_column("tasks", "assignee_account_id")
