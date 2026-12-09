"""Add workspace membership and ownership without claiming legacy rows."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

OWNED_TABLES = (
    "projects", "tasks", "ideas", "research", "decisions", "milestones", "activity", "notion_sync_map",
)


def upgrade() -> None:
    op.create_table(
        "identity_accounts",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("issuer", sa.Text(), nullable=False),
        sa.Column("subject", sa.String(255), nullable=False),
        sa.UniqueConstraint("issuer", "subject", name="uq_identity_accounts_issuer_subject"),
    )
    with op.batch_alter_table("identity_sessions") as batch:
        batch.add_column(sa.Column("account_id", sa.String(36), nullable=True))
        batch.create_foreign_key("fk_identity_sessions_account", "identity_accounts", ["account_id"], ["id"])

    op.create_table(
        "workspaces",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(160), nullable=False),
    )
    op.create_table(
        "workspace_memberships",
        sa.Column("workspace_id", sa.String(36), sa.ForeignKey("workspaces.id"), primary_key=True),
        sa.Column("account_id", sa.String(36), sa.ForeignKey("identity_accounts.id"), primary_key=True),
        sa.Column("role", sa.String(10), nullable=False),
        sa.CheckConstraint("role IN ('owner', 'editor', 'viewer')", name="ck_workspace_memberships_role"),
    )
    op.create_index("ix_workspace_memberships_account_id", "workspace_memberships", ["account_id"])

    for name in OWNED_TABLES:
        # Both supported engines accept an inline nullable foreign key without rewriting the table.
        op.execute(f"ALTER TABLE {name} ADD COLUMN workspace_id VARCHAR(36) REFERENCES workspaces (id)")
        op.create_index(f"ix_{name}_workspace_id", name, ["workspace_id"])


def downgrade() -> None:
    # Removing workspace columns would expose shared records to the old single-user API.
    if op.get_context().as_sql:
        raise RuntimeError("Workspace rollback requires an online check for workspace data.")
    if any(
        op.get_bind().scalar(sa.text(f"SELECT COUNT(*) FROM {name} WHERE workspace_id IS NOT NULL"))
        for name in OWNED_TABLES
    ) or op.get_bind().scalar(sa.text("SELECT COUNT(*) FROM workspaces")):
        raise RuntimeError("Workspace data exists. Restore a pre-workspace backup to roll back safely.")
    for name in reversed(OWNED_TABLES):
        with op.batch_alter_table(name, naming_convention={"fk": "fk_%(table_name)s_%(column_0_name)s"}) as batch:
            # Reflection supplies a name for SQLite's unnamed constraint.
            foreign_key = next(
                constraint for constraint in sa.inspect(op.get_bind()).get_foreign_keys(name)
                if constraint["constrained_columns"] == ["workspace_id"]
            )
            batch.drop_constraint(foreign_key["name"] or f"fk_{name}_workspace_id", type_="foreignkey")
            batch.drop_index(f"ix_{name}_workspace_id")
            batch.drop_column("workspace_id")
    op.drop_table("workspace_memberships")
    op.drop_table("workspaces")
    with op.batch_alter_table("identity_sessions") as batch:
        batch.drop_constraint("fk_identity_sessions_account", type_="foreignkey")
        batch.drop_column("account_id")
    op.drop_table("identity_accounts")
