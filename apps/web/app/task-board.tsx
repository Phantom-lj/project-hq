import { useState } from "react";

export const taskStatuses = ["Backlog", "Todo", "In Progress", "Blocked", "Review", "Done"] as const;
type TaskStatus = typeof taskStatuses[number];
export type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  priority: string;
  project_id: string;
  due_date?: string;
  depends_on?: string;
};

const nextStatus: Partial<Record<TaskStatus, TaskStatus>> = {
  Backlog: "Todo", Todo: "In Progress", "In Progress": "Review", Blocked: "Todo", Review: "Done",
};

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
  const filtered = tasks.filter((task) =>
    (!status || task.status === status) && (!priority || task.priority === priority)
    && task.title.toLowerCase().includes(query.trim().toLowerCase())
  );
  const columns = taskStatuses.filter((column) => !status || column === status);

  async function move(task: Task, target: TaskStatus) {
    setError("");
    setMoving(task.id);
    try {
      await onMove(task, target);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not move the task.");
    } finally {
      setMoving("");
    }
  }

  return (
    <>
      <div className="filterbar">
        <input className="filterinput" aria-label="Find a task" placeholder="Find a task…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select className="filterselect" aria-label="Task status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {taskStatuses.map((value) => <option key={value}>{value}</option>)}
        </select>
        <select className="filterselect" aria-label="Task priority" value={priority} onChange={(event) => setPriority(event.target.value)}>
          <option value="">All priorities</option>
          {["P0", "P1", "P2", "P3"].map((value) => <option key={value}>{value}</option>)}
        </select>
        <span className="muted small" role="status">{filtered.length} {filtered.length === 1 ? "task" : "tasks"}</span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="kanban hq-kanban" tabIndex={0} role="region" aria-label="Task board">
        {columns.map((column) => {
          const items = filtered.filter((task) => task.status === column);
          const target = nextStatus[column];
          return (
            <section className="kanban-col" key={column} aria-label={column}>
              <h2 className="kanban-title">{column}<span className="countpill">{items.length}</span></h2>
              {items.map((task) => (
                <article className="taskcard" key={task.id}>
                  <h3>{task.title}</h3>
                  <span className="muted small">{projectName(task.project_id)}</span>
                  <div className="rowbetween"><span className={`tag ${task.priority === "P0" ? "bad" : task.priority === "P1" ? "warn" : ""}`}>{task.priority}</span>
                    <span className="muted small">{task.due_date || "No due date"}</span></div>
                  {task.depends_on && <span className="muted small">Has dependencies</span>}
                  <div className="taskactions">
                    <button className="textbtn" aria-label={`${onAdd ? "Edit" : "View"} ${task.title}`} onClick={() => onEdit(task)}>{onAdd ? "Edit" : "View"}</button>
                    {onAdd && target && <button className="textbtn" disabled={Boolean(moving)} onClick={() => move(task, target)}>Move to {target}</button>}
                    {onAdd && <button className="textbtn dangertext" onClick={() => onDelete(task)}>Delete</button>}
                  </div>
                </article>
              ))}
              {!items.length && <p className="muted small board-empty">No tasks</p>}
              {onAdd && <button className="addtask" onClick={() => onAdd(column)}>Add task</button>}
            </section>
          );
        })}
      </div>
    </>
  );
}
