"""Preserve managed model selection on threads and model provenance on turns."""

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("copilot_threads", sa.Column("managed_model_id", sa.String(64)))
    op.add_column("copilot_threads", sa.Column("managed_model", sa.String(128)))
    op.add_column("copilot_turns", sa.Column("model", sa.String(128)))


def downgrade() -> None:
    if op.get_bind().scalar(sa.text(
        "SELECT 1 FROM copilot_threads WHERE managed_model_id IS NOT NULL LIMIT 1"
    )):
        raise RuntimeError("Downgrade would lose managed AI conversation settings.")
    op.drop_column("copilot_turns", "model")
    op.drop_column("copilot_threads", "managed_model")
    op.drop_column("copilot_threads", "managed_model_id")
