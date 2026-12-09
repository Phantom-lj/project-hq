"""Create the initial Project HQ schema."""

import sqlalchemy as sa
from alembic import op
from alembic.util import CommandError


revision = '0001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not op.get_context().as_sql:
        existing = set(sa.inspect(op.get_bind()).get_table_names()) - {"alembic_version"}
        if existing:
            raise CommandError(
                "The target database already contains tables. Use an empty database or "
                "follow the legacy SQLite adoption steps in README.md."
            )

    op.create_table(
        'activity',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('action', sa.String(length=100), nullable=False),
        sa.Column('entity_type', sa.String(length=50), nullable=False),
        sa.Column('entity_id', sa.String(length=36), nullable=False),
        sa.Column('summary', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_table(
        'decisions',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('title', sa.String(length=240), nullable=False),
        sa.Column('project_id', sa.String(length=36), nullable=False),
        sa.Column('context', sa.Text(), nullable=False),
        sa.Column('chosen_option', sa.Text(), nullable=False),
        sa.Column('rationale', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_decisions_title'), 'decisions', ['title'], unique=False)
    op.create_table(
        'ideas',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('title', sa.String(length=220), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('category', sa.String(length=80), nullable=False),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('impact', sa.Integer(), nullable=False),
        sa.Column('effort', sa.Integer(), nullable=False),
        sa.Column('project_id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_ideas_status'), 'ideas', ['status'], unique=False)
    op.create_index(op.f('ix_ideas_title'), 'ideas', ['title'], unique=False)
    op.create_table(
        'milestones',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('title', sa.String(length=220), nullable=False),
        sa.Column('project_id', sa.String(length=36), nullable=False),
        sa.Column('due_date', sa.String(length=20), nullable=False),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_milestones_title'), 'milestones', ['title'], unique=False)
    op.create_table(
        'notion_sync_map',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('entity_type', sa.String(length=50), nullable=False),
        sa.Column('local_id', sa.String(length=36), nullable=False),
        sa.Column('notion_page_id', sa.String(length=36), nullable=False),
        sa.Column('notion_url', sa.Text(), nullable=False),
        sa.Column('synced_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_notion_sync_map_entity_type'), 'notion_sync_map', ['entity_type'], unique=False)
    op.create_index(op.f('ix_notion_sync_map_local_id'), 'notion_sync_map', ['local_id'], unique=False)
    op.create_index(op.f('ix_notion_sync_map_notion_page_id'), 'notion_sync_map', ['notion_page_id'], unique=True)
    op.create_table(
        'projects',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('name', sa.String(length=160), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('priority', sa.String(length=4), nullable=False),
        sa.Column('progress', sa.Integer(), nullable=False),
        sa.Column('area', sa.String(length=80), nullable=False),
        sa.Column('next_action', sa.Text(), nullable=False),
        sa.Column('target_date', sa.String(length=20), nullable=False),
        sa.Column('documents_url', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_projects_name'), 'projects', ['name'], unique=False)
    op.create_index(op.f('ix_projects_status'), 'projects', ['status'], unique=False)
    op.create_table(
        'research',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('title', sa.String(length=260), nullable=False),
        sa.Column('url', sa.Text(), nullable=False),
        sa.Column('kind', sa.String(length=50), nullable=False),
        sa.Column('project_id', sa.String(length=36), nullable=False),
        sa.Column('summary', sa.Text(), nullable=False),
        sa.Column('tags', sa.String(length=500), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_research_title'), 'research', ['title'], unique=False)
    op.create_table(
        'tasks',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('title', sa.String(length=220), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('project_id', sa.String(length=36), nullable=False),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('priority', sa.String(length=4), nullable=False),
        sa.Column('assignee', sa.String(length=120), nullable=False),
        sa.Column('due_date', sa.String(length=20), nullable=False),
        sa.Column('depends_on', sa.Text(), nullable=False),
        sa.Column('document_url', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_tasks_project_id'), 'tasks', ['project_id'], unique=False)
    op.create_index(op.f('ix_tasks_status'), 'tasks', ['status'], unique=False)
    op.create_index(op.f('ix_tasks_title'), 'tasks', ['title'], unique=False)

def downgrade() -> None:
    op.drop_table('tasks')
    op.drop_table('research')
    op.drop_table('projects')
    op.drop_table('notion_sync_map')
    op.drop_table('milestones')
    op.drop_table('ideas')
    op.drop_table('decisions')
    op.drop_table('activity')
