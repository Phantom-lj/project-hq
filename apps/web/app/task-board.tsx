import { useEffect, useRef, useState } from "react";

export const taskStatuses = ["Backlog", "Todo", "In Progress", "Blocked", "Review", "Done"] as const;
type TaskStatus = typeof taskStatuses[number];
export type Task = {
  id: string;
  title: string;
  status: string;
  priority: string;
  project_id: string;
  due_date?: string;
  created_at?: string;
  parent_task_id?: string | null;
  depends_on?: string;
};

const nextStatus: Partial<Record<TaskStatus, TaskStatus>> = {
  Backlog: "Todo", Todo: "In Progress", "In Progress": "Review", Blocked: "Todo", Review: "Done",
};

function boardStatus(task: Task) {
  return task.status || "No status";
}

function isTaskStatus(status: string): status is TaskStatus {
  return taskStatuses.some((option) => option === status);
}

export function TaskBoard({ tasks, projectName, onAdd, onEdit, onMove, onDelete }: {
  tasks: Task[];
  projectName: (id: string) => string;
  onAdd?: (status: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onMove: (task: Task, status: TaskStatus) => Promise<void>;
  onDelete: (task: Task) => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [moving, setMoving] = useState("");
  const [error, setError] = useState("");
  const board = useRef<HTMLDivElement>(null);
  const statusFilter = useRef<HTMLSelectElement>(null);
  const [edges, setEdges] = useState({ earlier: false, later: false });
  const [moved, setMoved] = useState<{ id: string }>();
  const statusChoices = [...new Set([...taskStatuses, ...tasks.map(boardStatus)])];
  const filtered = tasks.filter((task) =>
    (!status || boardStatus(task) === status) && (!priority || task.priority === priority)
    && task.title.toLowerCase().includes(query.trim().toLowerCase())
  );
  const columns = statusChoices.filter((column) => !status || column === status)
    .map((label) => ({ label, items: filtered.filter((task) => boardStatus(task) === label) }));
  const emptyStatuses = status ? [] : columns.filter(({ items }) => items.length === 0);

  useEffect(() => {
    const element = board.current;
    if (!element) return;
    function measure() {
      if (!element) return;
      const earlier = element.scrollLeft > 1;
      const later = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setEdges((previous) => previous.earlier === earlier && previous.later === later ? previous : { earlier, later });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, [status, statusChoices.length]);

  useEffect(() => {
    if (!moved) return;
    const action = board.current?.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(moved.id)}"] [data-task-action]`);
    (action ?? statusFilter.current)?.focus();
  }, [moved]);

  function scrollBoard(direction: -1 | 1) {
    const element = board.current;
    if (element) element.scrollBy({ left: direction * element.clientWidth * 0.8 });
  }

  async function move(task: Task, target: TaskStatus, trigger: HTMLButtonElement) {
    setError("");
    setMoving(task.id);
    try {
      await onMove(task, target);
      if (document.activeElement === trigger || document.activeElement === document.body) {
        setMoved({ id: task.id });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not move the task.");
    } finally {
      setMoving("");
    }
  }

  return (
    <>
      <div className="filterbar task-board-filters">
        <input className="filterinput" aria-label="Find a task" placeholder="Find a task…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select ref={statusFilter} className="filterselect" aria-label="Task status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {statusChoices.map((value) => <option key={value}>{value}</option>)}
        </select>
        <select className="filterselect" aria-label="Task priority" value={priority} onChange={(event) => setPriority(event.target.value)}>
          <option value="">All priorities</option>
          {["P0", "P1", "P2", "P3"].map((value) => <option key={value}>{value}</option>)}
        </select>
        <span className="muted small" role="status">{filtered.length} {filtered.length === 1 ? "task" : "tasks"}</span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {(edges.earlier || edges.later) && <div className="task-board-scroll">
        <span className="muted small">Scroll to see all statuses.</span>
        <div className="pillrow">
          <button type="button" className="btn" aria-controls="workspace-task-board" disabled={!edges.earlier}
            onClick={() => scrollBoard(-1)}>Earlier statuses</button>
          <button type="button" className="btn" aria-controls="workspace-task-board" disabled={!edges.later}
            onClick={() => scrollBoard(1)}>Later statuses</button>
        </div>
      </div>}
      <div id="workspace-task-board" ref={board} className="kanban hq-kanban" tabIndex={0} role="region" aria-label="Task board">
        {columns.map(({ label, items }) => {
          const standardStatus = isTaskStatus(label) ? label : undefined;
          const target = standardStatus ? nextStatus[standardStatus] : undefined;
          return (
            <section className={`kanban-col ${!status && !items.length ? "task-board-empty-column" : ""}`}
              key={label} aria-label={label} data-status={label}>
              <h2 className="kanban-title">{label}<span className="countpill">{items.length}</span></h2>
              {items.map((task) => (
                <article className="taskcard" key={task.id} data-task-id={task.id}>
                  <h3>{task.title}</h3>
                  <span className="muted small">{projectName(task.project_id)}</span>
                  <div className="rowbetween"><span className={`tag ${task.priority === "P0" ? "bad" : task.priority === "P1" ? "warn" : ""}`}>{task.priority}</span>
                    <span className="muted small">{task.due_date || "No due date"}</span></div>
                  {task.depends_on && <span className="muted small">Has dependencies</span>}
                  <div className="taskactions">
                    <button className="textbtn" data-task-action aria-label={`${onAdd ? "Edit" : "View"} ${task.title}`} onClick={() => onEdit(task)}>{onAdd ? "Edit" : "View"}</button>
                    {onAdd && target && <button className="btn task-move" disabled={Boolean(moving)}
                      onClick={(event) => void move(task, target, event.currentTarget)}>
                      {moving === task.id ? "Moving…" : `Move to ${target}`}
                    </button>}
                    {onAdd && <button className="textbtn dangertext" onClick={() => onDelete(task)}>Delete</button>}
                  </div>
                </article>
              ))}
              {!items.length && <p className="muted small board-empty">No tasks</p>}
              {onAdd && standardStatus && <button className="addtask" onClick={() => onAdd(standardStatus)}>Add task</button>}
            </section>
          );
        })}
        {emptyStatuses.length > 0 && <details className="task-board-empty-statuses">
          <summary>{emptyStatuses.length} empty {emptyStatuses.length === 1 ? "status" : "statuses"}</summary>
          <ul>
            {emptyStatuses.map(({ label }) => <li key={label}>
              <span>{label}</span>
              {onAdd && isTaskStatus(label) && <button type="button" className="btn" aria-label={`Add task in ${label}`} onClick={() => onAdd(label)}>Add task</button>}
            </li>)}
          </ul>
        </details>}
      </div>
    </>
  );
}
