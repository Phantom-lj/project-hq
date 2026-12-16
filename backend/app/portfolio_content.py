from datetime import date, timedelta

from app.models import Decision, Idea, Milestone, ResearchItem, Task
from app.record_writes import create_project_record, create_record
from app.schemas import DecisionCreate, IdeaCreate, MilestoneCreate, ProjectCreate, ResearchCreate, TaskCreate

PROJECT_RECORDS = {
    "task": (Task, TaskCreate, "tasks", "description", 220),
    "milestone": (Milestone, MilestoneCreate, "milestones", "description", 220),
    "research": (ResearchItem, ResearchCreate, "research", "summary", 260),
    "idea": (Idea, IdeaCreate, "ideas", "description", 220),
    "decision": (Decision, DecisionCreate, "decisions", "context", 240),
}

TEMPLATES = {
    "release": {
        "label": "Software release",
        "project": {"name": "Release a web application", "details": "Ship a tested release and measure its first week."},
        "items": [
            ("task", "Run release smoke tests", "Exercise the main journeys on desktop and mobile."),
            ("task", "Write the release notes", "Summarize visible changes and support contacts."),
            ("milestone", "Release candidate ready", "Agree on release criteria and verify the candidate."),
            ("research", "Review rollout options", "Compare staged rollout, feature flags, and rollback costs."),
            ("idea", "Invite early feedback", "Ask a small test group to try the release before launch."),
            ("decision", "Choose rollback criteria", "Agree on observable triggers and the person who can halt the rollout."),
        ],
    },
    "research": {
        "label": "Research project",
        "project": {"name": "Run a research study", "details": "Answer a clear question and share the evidence."},
        "items": [
            ("task", "Draft the research questions", "List assumptions and define how each answer will be used."),
            ("task", "Run a pilot", "Try the study with a small sample and refine the protocol."),
            ("milestone", "Share findings", "Review the evidence and recommendations with stakeholders."),
            ("research", "Review existing evidence", "Capture sources, gaps, and findings that affect the study."),
            ("idea", "Compare alternative methods", "List approaches that could answer the same question faster."),
            ("decision", "Choose a study method", "Record the selected approach and why it fits the research question."),
        ],
    },
}


def materialize_plan(db, project, items):
    saved = create_project_record(db, project)
    for kind, values, server_values in items:
        model, schema, module, field, _ = PROJECT_RECORDS[kind]
        payload = schema(project_id=saved["id"], title=values["title"], **{field: values["details"]}, **server_values)
        create_record(db, model, payload, module)
    return saved


def seed_demo(db, account_id: str, today: date):
    def offset(days):
        return (today + timedelta(days=days)).isoformat()

    project = ProjectCreate(
        name="Community bike-share pilot", area="Community programmes", status="active",
        description="Pilot a 20-bike lending programme at two neighbourhood hubs.",
        target_date=offset(21), next_action="Confirm the second hub's storage agreement.",
    )
    sample = [
        ("task", "Map candidate hubs", "Shortlist accessible sites near transit.", {"status": "Done", "due_date": offset(-4)}),
        ("task", "Confirm storage agreement", "The library needs a signed overnight storage agreement.",
         {"status": "Blocked", "priority": "P1", "due_date": offset(-2)}),
        ("task", "Train volunteer mechanics", "Run a practical check-in and bike inspection session.",
         {"status": "In Progress", "due_date": offset(0)}),
        ("task", "Prepare pilot feedback form", "Ask riders about access, ease of use, and route safety.",
         {"due_date": offset(5)}),
        ("milestone", "Open the first lending hub", "Stock and inspect the first ten bikes.", {"due_date": offset(8)}),
        ("milestone", "Review pilot results", "Compare checkouts, bike availability, and rider feedback.", {"due_date": offset(21)}),
        ("research", "Neighbourhood travel survey", "Synthetic survey results suggest weekend demand is highest.", {"kind": "Field notes"}),
        ("idea", "Host a repair café", "Try a monthly drop-in workshop for simple repairs.", {}),
        ("decision", "Offer 48-hour loans", "The pilot uses a two-day loan to balance rider access and bike availability.",
         {"chosen_option": "48-hour loan"}),
    ]
    saved = materialize_plan(db, project, [
        (kind, {"title": title, "details": details}, fields) for kind, title, details, fields in sample
    ])
    for task in db.query(Task).filter_by(workspace_id=db.info["workspace_id"], project_id=saved["id"]):
        task.assignee_account_id = account_id
