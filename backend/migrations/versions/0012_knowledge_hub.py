"""Add workspace knowledge links, bookmarks, and attachments."""

import sqlalchemy as sa
from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table in ("ideas", "decisions"):
        op.add_column(table, sa.Column("tags", sa.String(500), nullable=False, server_default=sa.text("''")))
    op.create_table(
        "knowledge_bookmarks",
        sa.Column("workspace_id", sa.String(36), sa.ForeignKey("workspaces.id"), primary_key=True),
        sa.Column("account_id", sa.String(36), sa.ForeignKey("identity_accounts.id"), primary_key=True),
        sa.Column("kind", sa.String(16), primary_key=True),
        sa.Column("record_id", sa.String(36), primary_key=True),
    )
    op.create_table(
        "knowledge_links",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("workspace_id", sa.String(36), sa.ForeignKey("workspaces.id"), nullable=False),
        sa.Column("first_kind", sa.String(16), nullable=False),
        sa.Column("first_id", sa.String(36), nullable=False),
        sa.Column("second_kind", sa.String(16), nullable=False),
        sa.Column("second_id", sa.String(36), nullable=False),
        sa.UniqueConstraint("workspace_id", "first_kind", "first_id", "second_kind", "second_id", name="uq_knowledge_link_pair"),
    )
    op.create_index("ix_knowledge_links_workspace_id", "knowledge_links", ["workspace_id"])
    op.create_table(
        "knowledge_attachments",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("workspace_id", sa.String(36), sa.ForeignKey("workspaces.id"), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("record_id", sa.String(36), nullable=False),
        sa.Column("filename", sa.String(180), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
    )
    op.create_index("ix_knowledge_attachments_workspace_id", "knowledge_attachments", ["workspace_id"])


def downgrade() -> None:
    db = op.get_bind()
    for table in ("knowledge_attachments", "knowledge_links", "knowledge_bookmarks", "ideas", "decisions"):
        condition = " WHERE tags <> ''" if table in ("ideas", "decisions") else ""
        if db.scalar(sa.text(f"SELECT 1 FROM {table}{condition} LIMIT 1")):
            raise RuntimeError("Downgrade would lose Knowledge Hub data.")
    for table in ("knowledge_attachments", "knowledge_links", "knowledge_bookmarks"):
        op.drop_table(table)
    for table in ("ideas", "decisions"):
        op.drop_column(table, "tags")
