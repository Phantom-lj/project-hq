from datetime import date, datetime, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Milestone, Project, Task
from app.workspace_data import owned_select

COMPLETED_STATUSES = ("done", "completed")


def is_complete(status: str) -> bool:
    return status.strip().lower() in COMPLETED_STATUSES


def parse_day(value: str) -> date | None:
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        return None
    return parsed if parsed.isoformat() == value else None


def utc_day() -> date:
    return datetime.now(timezone.utc).date()


def deadline_state(status: str, value: str, as_of: date) -> str:
    if is_complete(status):
        return "completed"
    day = parse_day(value)
    if day is None:
        return "undated"
    if day < as_of:
        return "overdue"
    return "due today" if day == as_of else "upcoming"


def percent(done: int, total: int) -> int | None:
    return (100 * done + total // 2) // total if total else None


def portfolio_completion(db: Session) -> dict[str, int | None]:
    result = db.execute(owned_select(
        db, Task, Task.project_id, func.count(),
        func.count().filter(func.lower(func.trim(Task.status)).in_(COMPLETED_STATUSES)),
    ).where(Task.parent_task_id.is_(None)).group_by(Task.project_id))
    return {project_id: percent(done, total) for project_id, total, done in result}


def progress_metrics(project: Project, tasks: list[Task], milestones: list[Milestone], as_of: date) -> dict:
    parents = [task for task in tasks if not task.parent_task_id]
    completed = sum(is_complete(task.status) for task in parents)
    open_tasks = [task for task in tasks if not is_complete(task.status)]
    open_milestones = [milestone for milestone in milestones if not is_complete(milestone.status)]
    blocked = [task for task in open_tasks if task.status.strip().lower() == "blocked"]
    overdue_tasks = [task for task in open_tasks if deadline_state(task.status, task.due_date, as_of) == "overdue"]
    overdue_milestones = [item for item in open_milestones if deadline_state(item.status, item.due_date, as_of) == "overdue"]
    at_risk = [item for item in open_milestones if item.status.strip().lower() == "at risk"]
    target = parse_day(project.target_date)
    project_complete = is_complete(project.status)
    reasons = []
    if project.status.strip().lower() == "blocked":
        reasons.append("Project status is Blocked.")
    if project_complete and (open_tasks or open_milestones):
        reasons.append("The project is marked complete with unfinished work.")
    if target and target < as_of and not project_complete:
        reasons.append(f"Project target {target.isoformat()} has passed.")
    for records, label in ((blocked, "Blocked tasks"), (overdue_tasks, "Overdue tasks"),
                           (overdue_milestones, "Overdue milestones"), (at_risk, "At-risk milestones")):
        if records:
            titles = ", ".join(item.title for item in records[:3])
            suffix = f" and {len(records) - 3} more" if len(records) > 3 else ""
            reasons.append(f"{label} ({len(records)}): {titles}{suffix}.")
    health = ("Needs attention" if reasons else "Complete" if project_complete
              else "On hold" if project.status.strip().lower() == "paused"
              else "No work recorded" if not tasks and not milestones else "On track")
    return {
        "as_of": as_of.isoformat(),
        "completion": {"done": completed, "total": len(parents), "percent": percent(completed, len(parents))},
        "tasks": {"total": len(tasks), "open": len(open_tasks), "blocked": len(blocked), "overdue": len(overdue_tasks)},
        "milestones": {"total": len(milestones), "done": len(milestones) - len(open_milestones),
                       "overdue": len(overdue_milestones), "at_risk": len(at_risk)},
        "health": {"label": health, "reasons": reasons},
    }


def project_schedule(project: Project, tasks: list[Task], milestones: list[Milestone]) -> list[dict]:
    entries = []
    for kind, records in (("task", tasks), ("milestone", milestones)):
        for item in records:
            day = parse_day(item.due_date)
            entries.append({"id": item.id, "kind": kind, "title": item.title,
                            "date": day.isoformat() if day else None, "status": item.status})
    if day := parse_day(project.target_date):
        entries.append({"id": project.id, "kind": "target", "title": project.name,
                        "date": day.isoformat(), "status": project.status})
    return sorted(entries, key=lambda item: (item["date"] or "~", item["kind"], item["title"].lower(), item["id"]))
