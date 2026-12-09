from pydantic import BaseModel, Field, ConfigDict
from typing import Optional

class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str = ""
    status: str = "planning"
    priority: str = "P2"
    progress: int = Field(default=0, ge=0, le=100)
    area: str = ""
    next_action: str = ""
    target_date: str = ""
    documents_url: str = ""

class ProjectPatch(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    progress: Optional[int] = Field(default=None, ge=0, le=100)
    area: Optional[str] = None
    next_action: Optional[str] = None
    target_date: Optional[str] = None
    documents_url: Optional[str] = None

class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    description: str = ""
    project_id: str
    status: str = "Todo"
    priority: str = "P2"
    assignee: str = ""
    due_date: str = ""
    depends_on: str = ""
    document_url: str = ""

class TaskPatch(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    project_id: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    assignee: Optional[str] = None
    due_date: Optional[str] = None
    depends_on: Optional[str] = None
    document_url: Optional[str] = None

class IdeaCreate(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    description: str = ""
    category: str = "General"
    status: str = "Inbox"
    impact: int = Field(default=5, ge=1, le=10)
    effort: int = Field(default=5, ge=1, le=10)
    project_id: str = ""

class IdeaPatch(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    status: Optional[str] = None
    impact: Optional[int] = Field(default=None, ge=1, le=10)
    effort: Optional[int] = Field(default=None, ge=1, le=10)
    project_id: Optional[str] = None

class ResearchCreate(BaseModel):
    title: str = Field(min_length=1, max_length=260)
    url: str = ""
    kind: str = "Article"
    project_id: str = ""
    summary: str = ""
    tags: str = ""

class ResearchPatch(BaseModel):
    title: Optional[str] = None
    url: Optional[str] = None
    kind: Optional[str] = None
    project_id: Optional[str] = None
    summary: Optional[str] = None
    tags: Optional[str] = None

class DecisionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    project_id: str = ""
    context: str = ""
    chosen_option: str = ""
    rationale: str = ""

class DecisionPatch(BaseModel):
    title: Optional[str] = None
    project_id: Optional[str] = None
    context: Optional[str] = None
    chosen_option: Optional[str] = None
    rationale: Optional[str] = None

class MilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    project_id: str = ""
    due_date: str = ""
    status: str = "Planned"
    description: str = ""

class MilestonePatch(BaseModel):
    title: Optional[str] = None
    project_id: Optional[str] = None
    due_date: Optional[str] = None
    status: Optional[str] = None
    description: Optional[str] = None

class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    project_id: str = ""
