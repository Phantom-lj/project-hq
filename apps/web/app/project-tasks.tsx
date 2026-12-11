import { useState } from "react";
import type { Task } from "./task-board";

type ProjectTask = Task & {
  assignee?: string;
  document_url?: string;
  dependencies_valid?: boolean;
  dependency_titles?: string[];
};

export function ProjectTasks({ tasks, canEdit, onAdd, onEdit, onStart }: {
  tasks: ProjectTask[];
  canEdit: boolean;
  onAdd: () => void;
  onEdit: (task: ProjectTask) => void;
  onStart: (task: ProjectTask) => Promise<void>;
}) {
  const [starting, setStarting] = useState<string>();
  const [error, setError] = useState("");

  async function startTask(task: ProjectTask) {
    setStarting(task.id);
    setError("");
    try {
      await onStart(task);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not move the task.");
    } finally {
      setStarting(undefined);
    }
  }

  return (
    <section className="panel" aria-labelledby="project-tasks-title">
      <div className="sectionhead">
        <h3 id="project-tasks-title">Project tasks</h3>
        {canEdit && <button className="btn primary" onClick={onAdd}>Add task</button>}
      </div>
      {error && <p className="notice hq-error" role="alert">{error}</p>}
      {!tasks.length ? <div className="empty">
        {canEdit ? "Add a task to get started." : "No tasks yet."}
      </div> : <ul className="project-task-list">
        {tasks.map((task) => (
          <li key={task.id} className="project-task-row">
            <div>
              <h4>{task.title}</h4>
              <div className="pillrow">
                <span className={`tag ${task.status === "In Progress" ? "good" : ""}`}>{task.status}</span>
                <span className="tag">{task.priority}</span>
              </div>
              <p className="muted small">{task.assignee || "Unassigned"} · {task.due_date ? `Due ${task.due_date}` : "No due date"}
                {task.document_url && " · Document linked"}</p>
              {!!task.dependency_titles?.length && <p className="muted small">Depends on {task.dependency_titles.join(", ")}</p>}
              {task.depends_on && !task.dependencies_valid && <span className="tag warn">Check dependencies</span>}
            </div>
            <div className="project-task-actions">
              {canEdit && (task.status === "Backlog" || task.status === "Todo") && (
                <button className="btn primary" disabled={Boolean(starting)} aria-label={`Move ${task.title} to In Progress`}
                  onClick={() => void startTask(task)}>{starting === task.id ? "Moving task…" : "Move to In Progress"}</button>
              )}
              <button className="btn" aria-label={`${canEdit ? "Edit" : "View"} ${task.title}`} onClick={() => onEdit(task)}>
                {canEdit ? "Edit" : "View"}
              </button>
            </div>
          </li>
        ))}
      </ul>}
    </section>
  );
}
