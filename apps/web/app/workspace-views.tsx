import { useEffect, useState, type ReactNode } from "react";
import { calendarDateLabel, localCalendarDate } from "./calendar-date";
import { ProjectBriefing } from "./copilot";
import type { KnowledgeKind } from "./knowledge-hub";
import { ProjectSchedule, type ScheduleEntry } from "./project-intelligence";
import { ProjectProgress, type Project } from "./project-list";
import type { Task } from "./task-board";
import { chooseBriefingProject } from "./workspace-dashboard";
import { ProjectMark, WorkspaceIcon } from "./workspace-ui";

type Requester = (url: string, init?: RequestInit) => Promise<Response>;
type ScheduleMode = "calendar" | "timeline";
type Milestone = Record<string, unknown> & { id: string; title: string; project_id?: string; due_date?: string; status: string };
type WorkspaceEntry = ScheduleEntry & { record?: Task | Milestone };

export function WorkspaceSchedule({ mode, projects, tasks, milestones, onNavigate, onOpen }: {
  mode: ScheduleMode; projects: Project[]; tasks: Task[]; milestones: Milestone[];
  onNavigate: (mode: ScheduleMode) => void; onOpen: (entry: WorkspaceEntry) => void;
}) {
  const [projectId, setProjectId] = useState("");
  const names = new Map(projects.map((project) => [project.id, project.name]));
  const visible = (id?: string) => !projectId || projectId === id;
  const entries: WorkspaceEntry[] = [
    ...projects.filter((project) => project.target_date && visible(project.id)).map((project): WorkspaceEntry => ({
      id: project.id, kind: "target", title: project.name, date: project.target_date || null, status: project.status || "",
    })),
    ...tasks.filter((task) => visible(task.project_id)).map((task): WorkspaceEntry => ({
      id: task.id, kind: "task", title: task.title, date: task.due_date || null, status: task.status,
      projectName: names.get(task.project_id), record: task,
    })),
    ...milestones.filter((item) => visible(item.project_id)).map((item): WorkspaceEntry => ({
      id: item.id, kind: "milestone", title: item.title, date: item.due_date || null, status: item.status,
      projectName: item.project_id ? names.get(item.project_id) : undefined, record: item,
    })),
  ];
  return <div className="stack">
    <label className="field ws-project-filter">Filter by project
      <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
        <option value="">All projects</option>
        {projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}
      </select>
    </label>
    <ProjectSchedule scope="Workspace" entries={entries} today={localCalendarDate()} initialMode={mode}
      onModeChange={onNavigate} onOpen={(entry) => onOpen(entry)} />
  </div>;
}

export function WorkspaceBriefing({ api, projects, request }: { api: string; projects: Project[]; request: Requester }) {
  const [projectId, setProjectId] = useState("");
  const project = projects.find((item) => item.id === projectId) ?? chooseBriefingProject(projects);
  if (!project) return <section className="ws-card ws-empty"><h2>No projects to brief</h2><p>Project briefings become available when there is a project in this workspace.</p></section>;
  return <div className="stack">
    <label className="field ws-project-filter">Briefing project
      <select value={project.id} onChange={(event) => setProjectId(event.target.value)}>
        {projects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select>
    </label>
    <section className="ws-card ws-briefing-facts">
      <ProjectMark id={project.id} />
      <div><h2>Recorded facts</h2><p>{project.name}</p><ProjectProgress project={project} /></div>
    </section>
    <ProjectBriefing key={project.id} api={api} project={project} request={request} asOf={localCalendarDate()} />
  </div>;
}

type Note = Record<string, unknown> & {
  id: string; title: string; created_at?: string; updated_at?: string; project_id?: string;
  tags?: string; summary?: string; description?: string; context?: string;
};
const noteKinds = ["ideas", "research", "decisions"] as const;
const noteLabels = { ideas: "Idea", research: "Research", decisions: "Decision" };
type NoteEntry = { kind: KnowledgeKind; note: Note };

export function WorkspaceLibrary({ api, request, projects, revision, onOpen, onCreate }: {
  api: string; request: Requester; projects: Project[]; revision: number;
  onOpen: (kind: KnowledgeKind, note: Note) => void; onCreate?: (kind: KnowledgeKind) => void;
}) {
  const [entries, setEntries] = useState<NoteEntry[]>();
  const [query, setQuery] = useState("");
  const [projectId, setProjectId] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const groups = await Promise.all(noteKinds.map(async (kind) => {
          const response = await request(`${api}/api/${kind}`, { signal: controller.signal });
          if (!response.ok) throw new Error("Library unavailable.");
          const payload: { items: Note[] } = await response.json();
          return payload.items.map((note) => ({ kind, note }));
        }));
        const ordered = groups.flat().sort((a, b) =>
          (b.note.updated_at || b.note.created_at || "").localeCompare(a.note.updated_at || a.note.created_at || ""));
        if (!controller.signal.aborted) { setEntries(ordered); setFailed(false); }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [api, request, revision, attempt]);

  const names = new Map(projects.map((project) => [project.id, project.name]));
  const term = query.trim().toLowerCase();
  const visible = entries?.filter(({note}) =>
    (!projectId || note.project_id === projectId) &&
    [note.title, note.tags, note.summary, note.context, note.description].some((text) => text?.toLowerCase().includes(term)));
  return <div className="stack">
    <div className="ws-library-toolbar">
      <label className="field">Filter records<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label className="field">Related project<select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
        <option value="">All projects</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}
      </select></label>
      {onCreate && <details className="ws-create-note" onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.preventDefault();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}>
        <summary className="btn primary"><WorkspaceIcon name="plus" />New record</summary>
        <div className="panel">{noteKinds.map((kind) => <button className="btn" key={kind} onClick={(event) => {
          const menu = event.currentTarget.closest("details");
          if (menu) {
            menu.open = false;
            menu.querySelector("summary")?.focus();
          }
          onCreate(kind);
        }}>{noteLabels[kind]}</button>)}</div>
      </details>}
    </div>
    {failed && <div className="notice hq-error" role="alert">Could not load the library. <button className="btn" onClick={() => { setFailed(false); setAttempt((value) => value + 1); }}>Retry</button></div>}
    {!failed && !entries && <p className="loading" role="status">Loading library…</p>}
    {visible?.length ? <ul className="ws-library-grid">{visible.map(({kind,note}) => <li className="ws-card ws-note-card" key={`${kind}:${note.id}`}>
      <span className="ws-kicker">{noteLabels[kind]}</span>
      <h2><button className="tasktitle" onClick={() => onOpen(kind,note)}>{note.title}</button></h2>
      <p>{(note.summary || note.description || note.context || "").slice(0, 160)}</p>
      <span className="muted small">{(note.project_id && names.get(note.project_id)) || "No project"}</span>
    </li>)}</ul> : entries && !failed && <section className="ws-card ws-empty">
      <h2>{entries.length ? "No matching records" : "No knowledge records yet"}</h2>
      {!entries.length && <p>Ideas, research and decisions will appear here as your workspace adds them.</p>}
    </section>}
  </div>;
}

export function WorkspaceActivity({ rows }: {
  rows: { id: string; summary: string; entity_type: string; action: string; created_at: string }[];
}) {
  const [category, setCategory] = useState("");
  const categories = [...new Set(rows.map((row) => row.entity_type))].sort();
  const visible = rows.filter((row) => !category || row.entity_type === category);
  const days = new Map<string, ReactNode[]>();
  for (const row of visible) {
    const date = row.created_at.slice(0,10);
    const items = days.get(date) ?? [];
    items.push(<li key={row.id}><span className="ws-project-mark"><WorkspaceIcon name="activity" /></span>
      <div><strong>{row.summary}</strong><span className="muted small">{row.entity_type.replaceAll("_"," ")} · {row.action}</span></div></li>);
    days.set(date, items);
  }
  return <div className="stack">
    {categories.length > 0 && <label className="field ws-project-filter">Record type
      <select value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">All activity</option>{categories.map((item) => <option value={item} key={item}>{item.replaceAll("_"," ")}</option>)}
      </select>
    </label>}
    {days.size ? [...days].map(([day, items]) => <section className="ws-card" key={day}>
      <h2>{calendarDateLabel(day)}</h2><ul className="ws-activity-feed">{items}</ul>
    </section>) : <section className="ws-card ws-empty"><h2>{rows.length ? "No matching activity" : "No activity yet"}</h2></section>}
  </div>;
}
