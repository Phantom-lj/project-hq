import { useEffect, useState } from "react";
import type { Project } from "./project-list";
import { taskStatuses, type Task } from "./task-board";
import { localCalendarDate } from "./calendar-date";

const views = ["All", "Today", "Upcoming", "Overdue", "Completed"] as const;
type TaskView = typeof views[number];

function deadline(task: Task) {
  const due = task.due_date ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return "";
  const timestamp = new Date(`${due}T00:00:00Z`);
  return Number.isFinite(timestamp.valueOf()) && timestamp.toISOString().slice(0, 10) === due ? due : "";
}

function complete(task: Task) {
  return ["done", "completed"].includes(task.status.toLowerCase());
}

function group(task: Task, today: string): TaskView {
  if (complete(task)) return "Completed";
  const date = deadline(task);
  if (!date) return "All";
  if (date === today) return "Today";
  return date < today ? "Overdue" : "Upcoming";
}

export function MyTasks({ tasks, projects, onAdd, onOpen, onDone }: {
  tasks: Task[]; projects: Project[];
  onAdd?: () => void; onOpen: (task: Task) => void; onDone?: (task: Task) => Promise<void>;
}) {
  const [today, setToday] = useState(localCalendarDate);
  const [view, setView] = useState<TaskView>("All");
  const [project, setProject] = useState("");
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("deadline");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = window.setInterval(() => setToday(localCalendarDate()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const buckets = tasks.map((task) => ({ task, view: group(task, today) }));
  const filtered = buckets.filter(({ task, view: bucket }) => (
    (view === "All" || view === bucket) &&
    (!project || task.project_id === project) && (!priority || task.priority === priority) &&
    (!status || task.status === status) && task.title.toLowerCase().includes(query.trim().toLowerCase())
  )).map(({ task }) => task);
  filtered.sort((a, b) => {
    const byDate = (deadline(a) || "~").localeCompare(deadline(b) || "~");
    const byPriority = a.priority.localeCompare(b.priority);
    const byNewest = (b.created_at ?? "").localeCompare(a.created_at ?? "");
    return (sort === "priority" ? byPriority || byDate : sort === "newest" ? byNewest : byDate || byPriority)
      || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  });

  async function markDone(task: Task) {
    if (!onDone || pending) return;
    setPending(task.id);
    setError("");
    try { await onDone(task); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not complete the task."); }
    finally { setPending(""); }
  }

  return <div className="stack">
    <nav className="hq-subnav my-task-views" aria-label="Personal task views">
      {views.map((name) => <button className="workspace-tab" key={name}
        aria-current={name === view ? "page" : undefined} onClick={() => { setView(name); setStatus(""); }}>
        {name} <span className="tag">{name === "All" ? tasks.length : buckets.filter((row) => row.view === name).length}</span>
      </button>)}
    </nav>
    <div className="panel stack">
      <div className="rowbetween">
        <p className="muted small">{buckets.filter(({ task }) => !complete(task)).length} open · {buckets.filter((row) => row.view === "Overdue").length} overdue</p>
        {onAdd && <button className="btn primary" onClick={onAdd}>Quick add task</button>}
      </div>
      <div className="formgrid ws-task-filters">
        <label className="field">Search my tasks
          <input value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label className="field">Filter by project
          <select value={project} onChange={(event) => setProject(event.target.value)}>
            <option value="">All projects</option>
            {projects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="field">Filter by priority
          <select value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="">All priorities</option>
            {["P0", "P1", "P2", "P3"].map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="field">Filter by status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {[...new Set([...taskStatuses, ...tasks.map((item) => item.status)])].map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="field">Sort tasks
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="deadline">Deadline</option>
            <option value="priority">Priority</option>
            <option value="newest">Newest</option>
          </select>
        </label>
      </div>
    </div>
    {error && <p role="alert" className="notice hq-error">{error}</p>}
    {!tasks.length ? <div className="empty"><h2>No tasks assigned to you</h2>
      <p>Create a personal task or open a workspace task and assign it to yourself.</p>
    </div> : !filtered.length ? <div className="empty"><h2>No matching tasks</h2><p>Choose another view or change the filters.</p></div>
    : <ul className="panel stack personal-task-list" aria-label="My task results">
      {filtered.map((task) => <li className="listline" key={task.id}>
        <div className="personal-task-copy">
          <button className="tasktitle" onClick={() => onOpen(task)}>{task.title}</button>
          <p className="muted small">{projects.find((item) => item.id === task.project_id)?.name ?? "Project"}
            {task.parent_task_id && " · Subtask"} · {task.status} · {task.priority} · {deadline(task) ? `Due ${deadline(task)}` : "No due date"}</p>
        </div>
        {onDone && !complete(task) && <button className="btn" disabled={Boolean(pending)}
          aria-label={`Mark ${task.title} done`} onClick={() => void markDone(task)}>
          {pending === task.id ? "Saving…" : "Mark done"}</button>}
      </li>)}
    </ul>}
  </div>;
}
