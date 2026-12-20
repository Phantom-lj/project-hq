import { useState } from "react";
import { calendarDateLabel } from "./calendar-date";
import { HealthBadge, ProjectMark, WorkspaceIcon } from "./workspace-ui";

export type Project = {
  id: string;
  name: string;
  area?: string;
  status?: string;
  description?: string;
  created_at?: string;
  completion_percent?: number | null;
  completion?: { done: number; total: number; percent: number | null };
  health?: { label: string; reasons: string[] };
  target_date?: string;
  documents_url?: string;
  priority?: string;
  next_action?: string;
};

function statusLabel(status: string) {
  return status ? status[0].toUpperCase() + status.slice(1) : "No status";
}

export function ProjectProgress({ project }: { project: Project }) {
  const progress = project.completion_percent;
  return <div className="ws-progress">
    <progress max={100} value={progress ?? 0} aria-label={project.name + " task completion"} />
    <span>{progress == null ? "No tasks yet" : progress + "%"}</span>
  </div>;
}

export function ProjectRow({ project, onOpen }: { project: Project; onOpen: () => void }) {
  return <button className="ws-project-row" onClick={onOpen} aria-label={"Open " + project.name}>
    <span className="ws-project-row-name">
      <ProjectMark id={project.id} /><span><strong>{project.name}</strong>
        <small>{project.completion ? project.completion.done + " / " + project.completion.total + " tasks" : "Task count unavailable"}</small></span>
    </span>
    <ProjectProgress project={project} /><HealthBadge label={project.health?.label} />
  </button>;
}

function ProjectCard({ project, onOpen }: { project: Project; onOpen: () => void }) {
  return <button className="ws-card ws-portfolio-card" aria-label={"Open " + project.name} onClick={onOpen}>
    <span className="ws-card-top"><ProjectMark id={project.id} /><HealthBadge label={project.health?.label} /></span>
    <strong className="ws-project-title">{project.name}</strong>
    {project.description && <span className="ws-project-description">{project.description}</span>}
    {project.next_action && <span className="ws-project-next"><strong>Next action</strong> {project.next_action}</span>}
    <ProjectProgress project={project} />
    <span className="ws-card-meta"><span>{project.completion?.done ?? 0} / {project.completion?.total ?? 0} tasks</span>
      <span>{project.target_date ? calendarDateLabel(project.target_date) : "No target date"}</span></span>
    <span className="ws-card-meta"><span>{statusLabel(project.status ?? "")}</span><span>{project.priority}</span></span>
  </button>;
}

function targetOrder(project: Project) {
  return project.target_date && calendarDateLabel(project.target_date) !== "No date" ? project.target_date : "9999-99-99";
}

export function ProjectList({ projects, onOpen, onCreate }: {
  projects: Project[];
  onOpen: (id: string) => void;
  onCreate?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [health, setHealth] = useState("");
  const [sort, setSort] = useState("new");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const statuses = Array.from(new Set(["planning", "active", "blocked", "paused", "completed", ...projects.map(p => p.status ?? "")])).filter(Boolean);
  const healthOptions = Array.from(new Set(projects.flatMap(p => p.health ? [p.health.label] : []))).sort();
  const queryText = query.trim().toLowerCase();
  const matches = projects.filter((project) =>
    (!status || project.status === status) && (!health || project.health?.label === health) &&
    [project.name, project.area, project.description].some(value => value?.toLowerCase().includes(queryText)),
  ).sort((a,b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "target") return targetOrder(a).localeCompare(targetOrder(b));
    if (sort === "progress") return (b.completion_percent ?? -1) - (a.completion_percent ?? -1);
    return (b.created_at ?? "").localeCompare(a.created_at ?? "");
  });
  if (!projects.length) {
    return <section className="ws-card ws-empty"><h2>No projects yet</h2>
      <p>{onCreate ? "Create a project to give tasks and decisions a home." : "Projects will appear here when your team adds them."}</p>
      {onCreate && <button className="btn primary" onClick={onCreate}>Create project</button>}
    </section>;
  }
  return <>
    <div className="ws-portfolio-filters">
      <input type="search" aria-label="Find a project" placeholder="Find a project…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <select aria-label="Project status" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
      </select>
      <select aria-label="Project health" value={health} onChange={(e) => setHealth(e.target.value)}>
        <option value="">All health states</option>{healthOptions.map((value) => <option key={value}>{value}</option>)}
      </select>
      <select aria-label="Sort projects" value={sort} onChange={(e) => setSort(e.target.value)}>
        <option value="new">Newest first</option><option value="name">Name</option>
        <option value="target">Target date</option><option value="progress">Progress</option>
      </select>
      <div className="ws-view-choice" role="group" aria-label="Project layout">
        <button className="btn ws-icon-button" aria-label="Grid view" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}><WorkspaceIcon name="overview" /></button>
        <button className="btn ws-icon-button" aria-label="List view" aria-pressed={layout === "list"} onClick={() => setLayout("list")}><WorkspaceIcon name="list" /></button>
      </div>
    </div>
    <p role="status" className="ws-result-count">{matches.length} {matches.length === 1 ? "project" : "projects"}</p>
    {matches.length ? (layout === "grid" ? <div className="ws-portfolio-grid">{matches.map(project =>
      <ProjectCard key={project.id} project={project} onOpen={() => onOpen(project.id)} />)}</div>
      : <section className="ws-card ws-portfolio-list" aria-label="Projects in list view">{matches.map(project => <div className="ws-portfolio-list-item" key={project.id}>
        <ProjectRow project={project} onOpen={() => onOpen(project.id)} />
        <span className="ws-list-meta">{statusLabel(project.status ?? "")} · {project.target_date ? calendarDateLabel(project.target_date) : "No target date"}</span>
      </div>)}</section>)
      : <section className="ws-card ws-empty"><h2>No matching projects</h2><p>Try another name or filter.</p></section>}
  </>;
}
