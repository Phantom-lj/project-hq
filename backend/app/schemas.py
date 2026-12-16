from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, with_config
from typing_extensions import TypedDict

ProjectName = Annotated[str, Field(max_length=160)]
RecordTitle = Annotated[str, Field(max_length=220)]
ResearchTitle = Annotated[str, Field(max_length=260)]
DecisionTitle = Annotated[str, Field(max_length=240)]
ProjectId = Annotated[str, Field(max_length=36)]
Status = Annotated[str, Field(max_length=30)]
Priority = Annotated[str, Field(max_length=4)]
Area = Annotated[str, Field(max_length=80)]
Assignee = Annotated[str, Field(max_length=120)]
DateText = Annotated[str, Field(max_length=20)]
Category = Annotated[str, Field(max_length=80)]
ResearchKind = Annotated[str, Field(max_length=50)]
Tags = Annotated[str, Field(max_length=500)]
Progress = Annotated[int, Field(ge=0, le=100)]
IdeaScore = Annotated[int, Field(ge=1, le=10)]


class ProjectCreate(BaseModel):
    name: ProjectName = Field(min_length=1)
    description: str = ""
    status: Status = "planning"
    priority: Priority = "P2"
    progress: Progress = 0
    area: Area = ""
    next_action: str = ""
    target_date: DateText = ""
    documents_url: str = ""


# PATCH keys may be omitted. When present, each value must match its declared type.
class ProjectPatch(TypedDict, total=False):
    name: ProjectName
    description: str
    status: Status
    priority: Priority
    progress: Progress
    area: Area
    next_action: str
    target_date: DateText
    documents_url: str


class TaskCreate(BaseModel):
    title: RecordTitle = Field(min_length=1)
    description: str = ""
    project_id: ProjectId
    status: Status = "Todo"
    priority: Priority = "P2"
    assignee: Assignee = ""
    due_date: DateText = ""
    depends_on: str = ""
    document_url: str = ""


@with_config(ConfigDict(extra="forbid"))
class TaskPatch(TypedDict, total=False):
    title: RecordTitle
    description: str
    project_id: ProjectId
    status: Status
    priority: Priority
    assignee: Assignee
    due_date: DateText
    depends_on: str
    document_url: str


class IdeaCreate(BaseModel):
    title: RecordTitle = Field(min_length=1)
    description: str = ""
    category: Category = "General"
    tags: Tags = ""
    status: Status = "Inbox"
    impact: IdeaScore = 5
    effort: IdeaScore = 5
    project_id: ProjectId = ""


class IdeaPatch(TypedDict, total=False):
    title: RecordTitle
    description: str
    category: Category
    tags: Tags
    status: Status
    impact: IdeaScore
    effort: IdeaScore
    project_id: ProjectId


class ResearchCreate(BaseModel):
    title: ResearchTitle = Field(min_length=1)
    url: str = ""
    kind: ResearchKind = "Article"
    project_id: ProjectId = ""
    summary: str = ""
    tags: Tags = ""


class ResearchPatch(TypedDict, total=False):
    title: ResearchTitle
    url: str
    kind: ResearchKind
    project_id: ProjectId
    summary: str
    tags: Tags


class DecisionCreate(BaseModel):
    title: DecisionTitle = Field(min_length=1)
    project_id: ProjectId = ""
    context: str = ""
    chosen_option: str = ""
    rationale: str = ""
    tags: Tags = ""


class DecisionPatch(TypedDict, total=False):
    title: DecisionTitle
    project_id: ProjectId
    context: str
    chosen_option: str
    rationale: str
    tags: Tags


class MilestoneCreate(BaseModel):
    title: RecordTitle = Field(min_length=1)
    project_id: ProjectId = ""
    due_date: DateText = ""
    status: Status = "Planned"
    description: str = ""


class MilestonePatch(TypedDict, total=False):
    title: RecordTitle
    project_id: ProjectId
    due_date: DateText
    status: Status
    description: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    project_id: str = ""
