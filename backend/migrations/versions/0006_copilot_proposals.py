"""Store Copilot drafts and approval receipts separately from project records."""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "copilot_proposals",
        sa.Column("thread_id", sa.String(36), primary_key=True),
        sa.Column("turn_number", sa.Integer(), primary_key=True),
        sa.Column("items", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("receipt", sa.JSON(), nullable=True),
        sa.ForeignKeyConstraint(
            ("thread_id", "turn_number"), ("copilot_turns.thread_id", "copilot_turns.number"), ondelete="CASCADE",
        ),
    )


def downgrade() -> None:
    op.drop_table("copilot_proposals")
