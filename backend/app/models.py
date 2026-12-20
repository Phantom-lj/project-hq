from datetime import datetime, timezone
from sqlalchemy import CheckConstraint, DateTime, ForeignKey, ForeignKeyConstraint, Index, Integer, JSON, LargeBinary, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base

def now_utc():
    return datetime.now(timezone.utc)

class WorkspaceOwned:
    workspace_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("workspaces.id"), index=True)


class Project(WorkspaceOwned, Base):
    __tablename__ = "projects"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(30), default="planning", index=True)
    priority: Mapped[str] = mapped_column(String(4), default="P2")
    progress: Mapped[int] = mapped_column(Integer, default=0)
    area: Mapped[str] = mapped_column(String(80), default="")
    next_action: Mapped[str] = mapped_column(Text, default="")
    target_date: Mapped[str] = mapped_column(String(20), default="")
    documents_url: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc)

class Task(WorkspaceOwned, Base):
    __tablename__ = "tasks"
    __table_args__ = (Index("ix_tasks_workspace_assignee_account", "workspace_id", "assignee_account_id"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(220), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    project_id: Mapped[str] = mapped_column(String(36), ForeignKey("projects.id"), index=True)
    status: Mapped[str] = mapped_column(String(30), default="Todo", index=True)
    priority: Mapped[str] = mapped_column(String(4), default="P2")
    assignee: Mapped[str] = mapped_column(String(120), default="")
    assignee_account_id: Mapped[str | None] = mapped_column(String(36))
    parent_task_id: Mapped[str | None] = mapped_column(String(36), index=True)
    due_date: Mapped[str] = mapped_column(String(20), default="")
    depends_on: Mapped[str] = mapped_column(Text, default="")
    document_url: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc)

class TaskChecklistItem(Base):
    __tablename__ = "task_checklist_items"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    task_id: Mapped[str] = mapped_column(String(36), ForeignKey("tasks.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(220))
    completed: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class Idea(WorkspaceOwned, Base):
    __tablename__ = "ideas"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(220), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(80), default="General")
    tags: Mapped[str] = mapped_column(String(500), default="", server_default=text("''"))
    status: Mapped[str] = mapped_column(String(30), default="Inbox", index=True)
    impact: Mapped[int] = mapped_column(Integer, default=5)
    effort: Mapped[int] = mapped_column(Integer, default=5)
    project_id: Mapped[str] = mapped_column(String(36), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc)

class ResearchItem(WorkspaceOwned, Base):
    __tablename__ = "research"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(260), index=True)
    url: Mapped[str] = mapped_column(Text, default="")
    kind: Mapped[str] = mapped_column(String(50), default="Article")
    project_id: Mapped[str] = mapped_column(String(36), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    tags: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc)

class Decision(WorkspaceOwned, Base):
    __tablename__ = "decisions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(240), index=True)
    project_id: Mapped[str] = mapped_column(String(36), default="")
    context: Mapped[str] = mapped_column(Text, default="")
    chosen_option: Mapped[str] = mapped_column(Text, default="")
    rationale: Mapped[str] = mapped_column(Text, default="")
    tags: Mapped[str] = mapped_column(String(500), default="", server_default=text("''"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc)

class KnowledgeBookmark(WorkspaceOwned, Base):
    __tablename__ = "knowledge_bookmarks"
    workspace_id: Mapped[str] = mapped_column(String(36), ForeignKey("workspaces.id"), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(36), ForeignKey("identity_accounts.id"), primary_key=True)
    kind: Mapped[str] = mapped_column(String(16), primary_key=True)
    record_id: Mapped[str] = mapped_column(String(36), primary_key=True)


class KnowledgeLink(WorkspaceOwned, Base):
    __tablename__ = "knowledge_links"
    __table_args__ = (UniqueConstraint("workspace_id", "first_kind", "first_id", "second_kind", "second_id",
                                      name="uq_knowledge_link_pair"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(36), ForeignKey("workspaces.id"), index=True)
    first_kind: Mapped[str] = mapped_column(String(16))
    first_id: Mapped[str] = mapped_column(String(36))
    second_kind: Mapped[str] = mapped_column(String(16))
    second_id: Mapped[str] = mapped_column(String(36))


class KnowledgeAttachment(WorkspaceOwned, Base):
    __tablename__ = "knowledge_attachments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(36), ForeignKey("workspaces.id"), index=True)
    kind: Mapped[str] = mapped_column(String(16))
    record_id: Mapped[str] = mapped_column(String(36))
    filename: Mapped[str] = mapped_column(String(180))
    size: Mapped[int] = mapped_column(Integer)
    content: Mapped[bytes] = mapped_column(LargeBinary)


class Milestone(WorkspaceOwned, Base):
    __tablename__ = "milestones"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(220), index=True)
    project_id: Mapped[str] = mapped_column(String(36), default="")
    due_date: Mapped[str] = mapped_column(String(20), default="")
    status: Mapped[str] = mapped_column(String(30), default="Planned")
    description: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc, onupdate=now_utc)

class Activity(WorkspaceOwned, Base):
    __tablename__ = "activity"
    __table_args__ = (Index("ix_activity_workspace_project_time", "workspace_id", "project_id", "created_at"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    action: Mapped[str] = mapped_column(String(100))
    entity_type: Mapped[str] = mapped_column(String(50))
    entity_id: Mapped[str] = mapped_column(String(36))
    project_id: Mapped[str | None] = mapped_column(String(36))
    summary: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class NotionSyncMap(WorkspaceOwned, Base):
    __tablename__ = "notion_sync_map"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    entity_type: Mapped[str] = mapped_column(String(50), index=True)
    local_id: Mapped[str] = mapped_column(String(36), index=True)
    notion_page_id: Mapped[str] = mapped_column(String(36), unique=True, index=True)
    notion_url: Mapped[str] = mapped_column(Text, default="")
    synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class IdentitySession(Base):
    __tablename__ = "identity_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    provider_session_id: Mapped[str] = mapped_column(String(255), index=True)
    subject: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    account_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("identity_accounts.id", name="fk_identity_sessions_account")
    )


class IdentityAccount(Base):
    __tablename__ = "identity_accounts"
    __table_args__ = (UniqueConstraint("issuer", "subject", name="uq_identity_accounts_issuer_subject"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    issuer: Mapped[str] = mapped_column(Text)
    subject: Mapped[str] = mapped_column(String(255))


class Workspace(Base):
    __tablename__ = "workspaces"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))


class DemoWorkspace(Base):
    __tablename__ = "demo_workspaces"

    account_id: Mapped[str] = mapped_column(String(36), ForeignKey("identity_accounts.id"), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(36), ForeignKey("workspaces.id"), unique=True)


class ProjectPlanDraft(WorkspaceOwned, Base):
    __tablename__ = "project_plan_drafts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(36), ForeignKey("identity_accounts.id"))
    project: Mapped[dict] = mapped_column(JSON)
    items: Mapped[list] = mapped_column(JSON)
    source: Mapped[str] = mapped_column(String(160))
    status: Mapped[str] = mapped_column(String(12))
    project_id: Mapped[str | None] = mapped_column(String(36))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class WorkspaceMembership(Base):
    __tablename__ = "workspace_memberships"
    __table_args__ = (
        CheckConstraint("role IN ('owner', 'editor', 'viewer')", name="ck_workspace_memberships_role"),
    )

    workspace_id: Mapped[str] = mapped_column(String(36), ForeignKey("workspaces.id"), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(36), ForeignKey("identity_accounts.id"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(10))


class WorkspaceAISettings(Base):
    __tablename__ = "workspace_ai_settings"
    workspace_id: Mapped[str] = mapped_column(String(36), ForeignKey("workspaces.id"), primary_key=True)
    default_provider: Mapped[str] = mapped_column(String(10), default="ollama")
    external_enabled: Mapped[bool] = mapped_column(default=False)


class WorkspaceAIProvider(Base):
    __tablename__ = "workspace_ai_providers"
    workspace_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("workspace_ai_settings.workspace_id"), primary_key=True,
    )
    provider: Mapped[str] = mapped_column(String(10), primary_key=True)
    model: Mapped[str] = mapped_column(String(128))
    encrypted_key: Mapped[str | None] = mapped_column(Text)


class CopilotThread(WorkspaceOwned, Base):
    __tablename__ = "copilot_threads"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    workspace_id: Mapped[str] = mapped_column(String(36), ForeignKey("workspaces.id"), index=True)
    project_id: Mapped[str] = mapped_column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    account_id: Mapped[str] = mapped_column(String(36), ForeignKey("identity_accounts.id"))
    provider: Mapped[str] = mapped_column(String(10))
    managed_model_id: Mapped[str | None] = mapped_column(String(64))
    managed_model: Mapped[str | None] = mapped_column(String(128))
    title: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class CopilotTurn(Base):
    __tablename__ = "copilot_turns"
    thread_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("copilot_threads.id", ondelete="CASCADE"), primary_key=True,
    )
    number: Mapped[int] = mapped_column(Integer, primary_key=True)
    question: Mapped[str] = mapped_column(Text)
    answer: Mapped[str] = mapped_column(Text)
    model: Mapped[str | None] = mapped_column(String(128))
    regenerated_from: Mapped[int | None] = mapped_column(Integer)
    saved_research_id: Mapped[str | None] = mapped_column(String(36))


class CopilotProposal(Base):
    __tablename__ = "copilot_proposals"
    __table_args__ = (ForeignKeyConstraint(
        ("thread_id", "turn_number"), ("copilot_turns.thread_id", "copilot_turns.number"), ondelete="CASCADE",
    ),)
    thread_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    turn_number: Mapped[int] = mapped_column(Integer, primary_key=True)
    items: Mapped[list] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(12))
    receipt: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class ProjectTextImport(Base):
    __tablename__ = "project_text_imports"
    research_id: Mapped[str] = mapped_column(String(36), ForeignKey("research.id", ondelete="CASCADE"), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(36), ForeignKey("identity_accounts.id"))
    format: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(12))
    provider: Mapped[str | None] = mapped_column(String(10))
    managed_model_id: Mapped[str | None] = mapped_column(String(64))
    model: Mapped[str | None] = mapped_column(String(128))
    source_version: Mapped[str | None] = mapped_column(String(64))
    items: Mapped[list] = mapped_column(JSON)
    receipt: Mapped[dict | None] = mapped_column(JSON, nullable=True)
