import { calendarDateLabel } from "./calendar-date";
import { ProjectRow, type Project } from "./project-list";
import type { Task } from "./task-board";
import { WorkspaceIcon, WorkspacePanel, type WorkspaceIconName } from "./workspace-ui";

export type WorkspaceSummary = {
  as_of: string;
  projects_active: number;
  tasks_open: number;
  tasks_done: number;
  tasks_due_today: number;
  tasks_overdue: number;
  ideas_inbox: number;
  research_total: number;
  projects: Project[];
  recent_activity: { id: string; summary: string; created_at: string }[];
  upcoming_milestones: { id: string; project_id: string; title: string; due_date: string }[];
};

export function chooseBriefingProject(projects: Project[]) {
  return projects.find(project => project.status === "active") ?? projects[0];
}

export function WorkspaceDashboard({ summary, tasks, email, onProject, onProjectMilestones, onTask, onProjects, onActivity, onMilestones, onBriefing, onCreate, onPlan, onIdea, onNewTask }: {
  summary: WorkspaceSummary;
  tasks: Task[];
  email?: string;
  onProject: (id: string) => void;
  onProjectMilestones: (id: string) => void;
  onTask: (task: Task) => void;
  onProjects: () => void;
  onActivity: () => void;
  onMilestones: () => void;
  onBriefing?: (id: string) => void;
  onCreate?: () => void;
  onPlan?: () => void;
  onIdea?: () => void;
  onNewTask?: () => void;
}) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const accountName = email?.split("@")[0]?.split(/[._+-]/)[0];
  const name = accountName ? accountName.charAt(0).toUpperCase() + accountName.slice(1) : "";
  const open = tasks.filter(task => !["done", "completed"].includes(task.status.trim().toLowerCase()));
  const actionTasks = open.filter(task => task.due_date && task.due_date <= summary.as_of &&
    calendarDateLabel(task.due_date) !== "No date").sort((a,b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
  const briefing = chooseBriefingProject(summary.projects);
  const names = new Map(summary.projects.map(project => [project.id, project.name]));
  const metrics: { label: string; value: number; detail: string; icon: WorkspaceIconName }[] = [
    { label: "Active projects", value: summary.projects_active, detail: summary.projects.length + " in workspace", icon: "projects" },
    { label: "Open tasks", value: summary.tasks_open, detail: summary.tasks_overdue + " overdue", icon: "tasks" },
    { label: "Due today", value: summary.tasks_due_today, detail: calendarDateLabel(summary.as_of), icon: "calendar" },
    { label: "Completed tasks", value: summary.tasks_done, detail: "All project tasks", icon: "flag" },
  ];
  return <div className="ws-dashboard">
    <div className="ws-page-heading">
      <div>
        <p className="ws-kicker">{new Intl.DateTimeFormat(undefined,{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(summary.as_of + "T00:00:00Z"))}</p>
        <h1>{greeting}{name && ", " + name}</h1>
        <p>{summary.tasks_due_today} due today · {summary.tasks_overdue} overdue</p>
      </div>
      {onPlan && <button className="btn" onClick={onPlan}><WorkspaceIcon name="ai" />Plan a project</button>}
    </div>
    <section className="ws-metrics" aria-label="Workspace metrics">{metrics.map((metric,index) =>
      <article className="ws-card ws-metric" key={metric.label}>
        <span>{metric.label}</span><div><strong>{metric.value}</strong><span data-color={index} className="ws-project-mark"><WorkspaceIcon name={metric.icon} /></span></div>
        <small>{metric.detail}</small>
      </article>)}</section>
    {!summary.projects.length && <section className="ws-card ws-empty">
      <h2>{onCreate ? "Create your first project" : "No projects yet"}</h2>
      <p>{onCreate ? "Start with a goal, then add tasks as you work." : "Projects will appear here when your team adds them."}</p>
      {onCreate && <button className="btn primary" onClick={onCreate}>Create project</button>}
    </section>}
    <div className="ws-dashboard-columns">
      <div className="ws-dashboard-column">
        <WorkspacePanel title="Projects" action={<button className="textbtn" onClick={onProjects}>View all <WorkspaceIcon name="arrow" /></button>}>
          {summary.projects.length ? summary.projects.slice(0,5).map(project => <ProjectRow key={project.id} project={project}
            onOpen={() => onProject(project.id)} />) : <p className="muted">Your projects will appear here.</p>}
        </WorkspacePanel>
        <WorkspacePanel title="Due today and overdue">
          {actionTasks.length ? <ul className="ws-dashboard-list">{actionTasks.slice(0,8).map(task =>
            <li key={task.id}><button type="button" onClick={() => onTask(task)}>
              <span><strong>{task.title}</strong><small>{names.get(task.project_id)}</small></span>
              <span className="ws-health" data-tone={task.due_date === summary.as_of ? "neutral" : "attention"}>
                {task.due_date === summary.as_of ? "Today" : "Overdue"} · {calendarDateLabel(task.due_date)}
              </span>
            </button></li>)}</ul> : <p className="muted">No open tasks due today or overdue.</p>}
        </WorkspacePanel>
        <WorkspacePanel title="Recent activity" action={<button className="textbtn" onClick={onActivity}>View activity</button>}>
          {summary.recent_activity.length ? <ul className="ws-dashboard-list">{summary.recent_activity.slice(0,5).map(event => <li className="ws-activity-row" key={event.id}>
            <span>{event.summary}</span><time dateTime={event.created_at}>{calendarDateLabel(event.created_at.slice(0,10))}</time>
          </li>)}</ul> : <p className="muted">Activity appears here as you work.</p>}
        </WorkspacePanel>
      </div>
      <div className="ws-dashboard-column">
        {onBriefing && <section className="ws-card ws-briefing-card">
          <h2><WorkspaceIcon name="ai" />Copilot daily briefing</h2>
          <p>{briefing ? "Open the latest project facts and request a briefing when you’re ready." : "Create a project to use daily briefings."}</p>
          {briefing && <button className="btn" onClick={() => onBriefing(briefing.id)}>Open briefing <WorkspaceIcon name="arrow" /></button>}
        </section>}
        <WorkspacePanel title="Upcoming milestones" action={<button className="textbtn" onClick={onMilestones}>View all</button>}>
          {summary.upcoming_milestones.length ? <ul className="ws-dashboard-list">{summary.upcoming_milestones.slice(0,5).map(item =>
            <li key={item.id}><button onClick={() => onProjectMilestones(item.project_id)}>
              <span><strong>{item.title}</strong><small>{names.get(item.project_id)}</small></span>
              <time dateTime={item.due_date}>{calendarDateLabel(item.due_date)}</time>
            </button></li>)}</ul> : <p className="muted">No upcoming milestones.</p>}
        </WorkspacePanel>
        {onIdea && <WorkspacePanel title="Quick capture">
          <div className="pillrow"><button className="btn" onClick={onIdea}>Capture idea</button>
            {onNewTask && <button className="btn" onClick={onNewTask}>Add task</button>}</div>
          <small>{summary.ideas_inbox} ideas in inbox · {summary.research_total} research items</small>
        </WorkspacePanel>}
      </div>
    </div>
  </div>;
}
