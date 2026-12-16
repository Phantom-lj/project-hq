import { useState } from "react";

export type Project = {
  id: string;
  name: string;
  area?: string;
  status?: string;
  description?: string;
  progress?: number;
  completion_percent?: number | null;
  target_date?: string;
  documents_url?: string;
  priority?: string;
  next_action?: string;
};

const statuses = ["planning", "active", "blocked", "paused", "completed"];

function statusLabel(status?: string) {
  return status ? status[0].toUpperCase() + status.slice(1) : "No status";
}

export function ProjectCard({ project, onOpen }: { project: Project; onOpen: () => void }) {
  const progress = project.completion_percent;
  return (
    <article className="projectcard">
      <div className="projecttop">
        <div><h3 className="projectname">{project.name}</h3><span className="muted small">{project.area || "General"}</span></div>
        <span className={`tag ${project.status === "blocked" ? "bad" : project.status === "completed" || project.status === "active" ? "good" : ""}`}>{statusLabel(project.status)}</span>
      </div>
      {project.description && <p className="project-description">{project.description}</p>}
      <div>
        <div className="rowbetween small"><span>Task progress</span><span>{progress == null ? "No tasks yet" : `${progress}%`}</span></div>
        {progress != null && <progress className="project-progress" value={progress} max={100} aria-label={`${project.name} progress`} />}
      </div>
      {project.next_action && <p className="project-next"><strong>Next action</strong>{project.next_action}</p>}
      <div className="rowbetween project-actions">
        <span className="tag">{project.priority || "No priority"}</span>
        <button className="btn" aria-label={`Open ${project.name}`} onClick={onOpen}>Open project</button>
      </div>
    </article>
  );
}

export function ProjectList({
  projects, onOpen, onCreate,
}: {
  projects: Project[];
  onOpen: (id: string) => void;
  onCreate?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  if (!projects.length) {
    return <section className="empty"><h2>No projects yet</h2>
      <p>{onCreate ? "Create a project to give tasks and decisions a home." : "Projects will appear here when your team adds them."}</p>
      {onCreate && <button className="btn primary" onClick={onCreate}>Create project</button>}
    </section>;
  }
  const normalized = query.trim().toLowerCase();
  const matches = projects.filter((project) =>
    (!status || project.status === status)
    && [project.name, project.area ?? ""].some((value) => value.toLowerCase().includes(normalized))
  );
  return (
    <>
      <div className="filterbar">
        <input className="filterinput" aria-label="Find a project" placeholder="Find by name or area…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select className="filterselect" aria-label="Project status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
        </select>
        <span className="muted small" role="status">{matches.length} {matches.length === 1 ? "project" : "projects"}</span>
      </div>
      {matches.length ? <div className="projectgrid">{matches.map((project) =>
        <ProjectCard key={project.id} project={project} onOpen={() => onOpen(project.id)} />
      )}</div> : <div className="empty">No projects match these filters.</div>}
    </>
  );
}
