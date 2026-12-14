"""Track optional proposals from imported project text."""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "project_text_imports",
        sa.Column("research_id", sa.String(36), sa.ForeignKey("research.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("account_id", sa.String(36), sa.ForeignKey("identity_accounts.id"), nullable=False),
        sa.Column("format", sa.String(10), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("provider", sa.String(10), nullable=True),
        sa.Column("source_version", sa.String(64), nullable=True),
        sa.Column("items", sa.JSON(), nullable=False),
        sa.Column("receipt", sa.JSON(), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("project_text_imports")
