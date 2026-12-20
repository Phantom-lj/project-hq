import { useEffect, useState, type KeyboardEvent } from "react";
import type { Task } from "./task-board";

type CheckItem = { id: string; title: string; completed: boolean };
type Details = {
  assignment: "mine" | "other" | "unassigned";
  parent: { id: string; title: string } | null;
  subtasks: Task[];
  checklist: CheckItem[];
};
type Requester = (url: string, init?: RequestInit) => Promise<Response>;

async function readDetails(response: Response): Promise<Details> {
  const body = await response.json();
  if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Could not load task details.");
  return body;
}

export function TaskBreakdown({ taskId, projectId, api, request, readOnly, locked, onChange }: {
  taskId: string; projectId: string; api: string; request: Requester;
  readOnly: boolean; locked: boolean; onChange: () => Promise<void>;
}) {
  const root = `${api}/api/tasks/${encodeURIComponent(taskId)}`;
  const [details, setDetails] = useState<Details>();
  const [subtask, setSubtask] = useState("");
  const [checkTitle, setCheckTitle] = useState("");
  const [assignSubtask, setAssignSubtask] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    request(`${root}/details`, { signal: controller.signal }).then(readDetails).then((result) => {
      if (!controller.signal.aborted) setDetails(result);
    }).catch((cause) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [request, root, revision]);

  async function change(path: string, method: string, data?: object, after?: () => void) {
    if (busy || locked || readOnly) return;
    setBusy(true);
    setError("");
    try {
      const result = await request(path, {
        method, headers: data ? { "Content-Type": "application/json" } : undefined,
        body: data ? JSON.stringify(data) : undefined,
      });
      if (!result.ok) {
        const body = await result.json().catch(() => ({}));
        throw new Error(typeof body.detail === "string" ? body.detail : "Could not save this task change.");
      }
      after?.();
      setDetails(await readDetails(await request(`${root}/details`)));
      await onChange();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this task change.");
    } finally {
      setBusy(false);
    }
  }

  function enter(event: KeyboardEvent<HTMLInputElement>, handle: () => void) {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      handle();
    }
  }
  const addSubtask = () => {
    if (subtask.trim()) void change(`${api}/api/tasks`, "POST", {
      title: subtask.trim(), project_id: projectId, parent_task_id: taskId, assign_to_me: assignSubtask,
    }, () => { setSubtask(""); setAssignSubtask(false); });
  };
  const addItem = () => {
    if (checkTitle.trim()) void change(`${root}/checklist`, "POST", { title: checkTitle.trim() }, () => setCheckTitle(""));
  };

  if (!details) return error ? <div className="stack"><p role="alert">{error}</p>
    <button type="button" className="btn" onClick={() => { setError(""); setRevision(revision + 1); }}>Retry task details</button>
  </div> : <p role="status">Loading task details…</p>;

  return <fieldset className="stack task-breakdown" disabled={busy || locked}>
    <legend>Assignment, subtasks and checklist</legend>
    <div className="pillrow">
      <span className="tag">{details.assignment === "mine" ? "Assigned to you"
        : details.assignment === "other" ? "Assigned to a workspace member" : "Unassigned account"}</span>
      {!readOnly && details.assignment !== "other" && <button type="button" className="btn"
        onClick={() => void change(`${root}/my-assignment`, "PUT", { assigned: details.assignment !== "mine" })}>
        {details.assignment === "mine" ? "Unassign myself" : "Assign to me"}
      </button>}
    </div>
    {details.parent ? <p className="muted small">Subtask of {details.parent.title}</p> : <section className="stack">
      <h3>Subtasks</h3>
      {details.subtasks.length > 0 ? <ul className="stack task-detail-list">{details.subtasks.map((item) =>
        <li key={item.id} className="rowbetween"><span>{item.title}</span><span className="tag">{item.status}</span></li>
      )}</ul> : <p className="muted small">No subtasks yet.</p>}
      {!readOnly && <>
        <label className="field">Subtask title
          <input value={subtask} maxLength={220} onChange={(event) => setSubtask(event.target.value)}
            onKeyDown={(event) => enter(event, addSubtask)} />
        </label>
        <div className="pillrow">
          <label><input type="checkbox" checked={assignSubtask} onChange={(event) => setAssignSubtask(event.target.checked)} /> Assign subtask to me</label>
          <button type="button" className="btn" disabled={!subtask.trim()} onClick={addSubtask}>Add subtask</button>
        </div>
      </>}
    </section>}
    <section className="stack">
      <h3>Checklist <span className="muted small">{details.checklist.filter((item) => item.completed).length} / {details.checklist.length}</span></h3>
      <ul className="stack task-detail-list">{details.checklist.map((item) => <li key={item.id} className="rowbetween">
        <label><input type="checkbox" checked={item.completed} disabled={readOnly}
          onChange={(event) => void change(`${root}/checklist/${item.id}`, "PATCH", { completed: event.target.checked })} /> {item.title}</label>
        {!readOnly && <button type="button" className="btn" aria-label={`Remove checklist item ${item.title}`}
          onClick={() => void change(`${root}/checklist/${item.id}`, "DELETE")}>Remove</button>}
      </li>)}</ul>
      {!readOnly && <>
        <label className="field">Checklist item
          <input maxLength={220} value={checkTitle} onChange={(event) => setCheckTitle(event.target.value)}
            onKeyDown={(event) => enter(event, addItem)} />
        </label>
        <div><button type="button" className="btn" disabled={!checkTitle.trim()} onClick={addItem}>Add checklist item</button></div>
      </>}
    </section>
    {!readOnly && <p className="muted small">Assignment, subtask, and checklist changes save immediately.</p>}
    {busy && <p role="status">Saving task details…</p>}
    {error && <p role="alert" className="notice hq-error">{error}</p>}
  </fieldset>;
}
