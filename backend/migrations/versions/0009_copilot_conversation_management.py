"""Store conversation titles, alternative replies, and saved research links."""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("copilot_threads", sa.Column("title", sa.String(120)))
    op.add_column("copilot_turns", sa.Column("regenerated_from", sa.Integer()))
    op.add_column("copilot_turns", sa.Column("saved_research_id", sa.String(36)))
    op.add_column("project_text_imports", sa.Column("managed_model_id", sa.String(64)))
    op.add_column("project_text_imports", sa.Column("model", sa.String(128)))


def downgrade() -> None:
    for column in ("model", "managed_model_id"):
        op.drop_column("project_text_imports", column)
    for column in ("saved_research_id", "regenerated_from"):
        op.drop_column("copilot_turns", column)
    op.drop_column("copilot_threads", "title")
