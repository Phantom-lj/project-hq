"""Record the project associated with an activity event."""

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("activity", sa.Column("project_id", sa.String(36), nullable=True))
    op.create_index("ix_activity_workspace_project_time", "activity", ["workspace_id", "project_id", "created_at"])
    # Only direct project events identify their historical project unambiguously.
    op.execute("""
        UPDATE activity SET project_id = entity_id
        WHERE entity_type = 'project' AND EXISTS (
            SELECT 1 FROM projects WHERE projects.id = activity.entity_id
            AND (projects.workspace_id = activity.workspace_id OR
                 (projects.workspace_id IS NULL AND activity.workspace_id IS NULL))
        )
    """)


def downgrade() -> None:
    op.drop_index("ix_activity_workspace_project_time", table_name="activity")
    op.drop_column("activity", "project_id")
