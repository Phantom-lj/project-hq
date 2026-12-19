import { useState } from "react";
import { calendarDateLabel } from "./calendar-date";
import type { Project } from "./project-list";

export type ProjectMetrics = {
  as_of: string;
  completion: { done: number; total: number; percent: number | null };
  tasks: { total: number; open: number; blocked: number; overdue: number };
  milestones: { total: number; done: number; overdue: number; at_risk: number };
  health: { label: string; reasons: string[] };
};
export type ScheduleEntry = {
  id: string; kind: "task" | "milestone" | "target"; title: string; date: string | null; status: string;
  projectName?: string;
};
export type ProjectActivity = { id: string; summary: string; created_at: string };

const kindLabels = { task: "Task", milestone: "Milestone", target: "Project target" };

function finished(entry: ScheduleEntry) {
  return ["done", "completed"].includes(entry.status.trim().toLowerCase());
}

export function ProjectOverview({ project, metrics, recent, entries, onTasks, onMilestones, onSchedule, onEdit }: {
  project: Project; metrics: ProjectMetrics; recent: ProjectActivity[]; entries: ScheduleEntry[];
  onTasks: () => void; onMilestones: () => void; onSchedule: () => void; onEdit?: () => void;
}) {
  const upcoming = entries.filter((entry) => entry.date && entry.date >= metrics.as_of && !finished(entry)).slice(0, 5);
  return <>
    <section className="workspace-stats" aria-label="Calculated project metrics">
      <div className="mini-stat"><span className="muted small">Open tasks</span>
        <strong>{metrics.tasks.open}</strong><span className="small">{metrics.tasks.blocked} blocked · {metrics.tasks.overdue} overdue</span>
      </div>
      <div className="mini-stat"><span className="muted small">Milestones complete</span>
        <strong>{metrics.milestones.done} / {metrics.milestones.total}</strong>
        <button type="button" className="textbtn" onClick={onMilestones}>View milestones</button>
      </div>
      <div className="mini-stat"><span className="muted small">Project health</span><strong>{metrics.health.label}</strong>
        <span className="small">As of {calendarDateLabel(metrics.as_of)}</span>
      </div>
    </section>
    <div className="grid3 workspace-section">
      <section className="panel"><h3>Health details</h3>
        {metrics.health.reasons.length ? <ul className="intelligence-reasons">{metrics.health.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
          : <p className="muted small">No health flags in current project records.</p>}
        <button className="textbtn" type="button" onClick={onTasks}>View project tasks</button>
      </section>
      <section className="panel"><h3>Next action</h3>
        <p>{project.next_action || "No next action recorded."}</p>
        {onEdit && <button className="textbtn" type="button" onClick={onEdit}>Update project</button>}
      </section>
      <section className="panel"><h3>Project documents</h3>
        {project.documents_url ? <a className="textlink" href={project.documents_url} target="_blank" rel="noreferrer">Open document link ↗</a>
          : <p className="muted small">No document link recorded.</p>}
      </section>
      <section className="panel wide-panel">
        <div className="sectionhead"><h3>Upcoming dates</h3><button className="textbtn" type="button" onClick={onSchedule}>Open schedule</button></div>
        {upcoming.length ? <EntryList entries={upcoming} /> : <p className="muted small">No upcoming dates for open work.</p>}
      </section>
      <section className="panel"><h3>Recent project activity</h3>
        {recent.length ? <ul className="intelligence-list">{recent.map((event) => <li className="listline" key={event.id}>
          <span>{event.summary}</span><time className="muted small" dateTime={event.created_at}>{calendarDateLabel(event.created_at.slice(0, 10))}</time>
        </li>)}</ul> : <p className="muted small">No project activity recorded yet.</p>}
      </section>
    </div>
  </>;
}

function EntryList({ entries, onOpen }: { entries: ScheduleEntry[]; onOpen?: (entry: ScheduleEntry) => void }) {
  return <ul className="intelligence-list">{entries.map((entry) => <li className="listline" key={`${entry.kind}:${entry.id}`}>
    <div>{onOpen ? <button type="button" className="tasktitle" onClick={() => onOpen(entry)}>{entry.title}</button> : <strong>{entry.title}</strong>}
      <p className="muted small">{[kindLabels[entry.kind], entry.projectName, entry.status].filter(Boolean).join(" · ")}</p></div>
    <span className="tag">{calendarDateLabel(entry.date)}</span>
  </li>)}</ul>;
}

const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const week = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function ProjectSchedule({ entries, today, onOpen, initialMode = "calendar", onModeChange, scope = "Project" }: {
  entries: ScheduleEntry[]; today: string; onOpen: (entry: ScheduleEntry) => void; initialMode?: "calendar" | "timeline";
  onModeChange?: (mode: "calendar" | "timeline") => void;
  scope?: string;
}) {
  const [localMode, setLocalMode] = useState(initialMode);
  const mode = onModeChange ? initialMode : localMode;
  const selectMode = onModeChange ?? setLocalMode;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const monthStart = new Date(`${month}-01T00:00:00Z`);
  const monthEnd = new Date(monthStart);
  monthEnd.setUTCMonth(monthStart.getUTCMonth() + 1, 0);
  const dates = Array.from({ length: monthEnd.getUTCDate() }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
  const dated = entries.filter((entry) => entry.date).sort((first, second) => first.date!.localeCompare(second.date!));
  const undated = entries.filter((entry) => !entry.date);
  const monthEntries = dated.filter((entry) => entry.date?.startsWith(`${month}-`));
  const visible = selected ? monthEntries.filter((entry) => entry.date === selected) : monthEntries;
  const dayEntries = new Map<string, ScheduleEntry[]>();
  for (const entry of monthEntries) {
    if (!entry.date) continue;
    const day = dayEntries.get(entry.date) ?? [];
    day.push(entry);
    dayEntries.set(entry.date, day);
  }
  const timelineMonths = new Map<string, ScheduleEntry[]>();
  if (mode === "timeline") {
    for (const entry of dated) {
      const key = entry.date!.slice(0, 7);
      const group = timelineMonths.get(key) ?? [];
      group.push(entry);
      timelineMonths.set(key, group);
    }
  }

  function moveMonth(offset: number) {
    const next = new Date(monthStart);
    next.setUTCMonth(next.getUTCMonth() + offset);
    setMonth(next.toISOString().slice(0, 7));
    setSelected(null);
  }

  return <div className="stack">
    <nav className="hq-subnav" aria-label="Schedule views">
      <button className="workspace-tab" aria-current={mode === "calendar" ? "page" : undefined} onClick={() => selectMode("calendar")}>Calendar</button>
      <button className="workspace-tab" aria-current={mode === "timeline" ? "page" : undefined} onClick={() => selectMode("timeline")}>Timeline</button>
    </nav>
    {mode === "calendar" ? <section className="panel stack">
      <div className="rowbetween schedule-header">
        <h3 aria-live="polite">{monthLabel.format(monthStart)}</h3>
        <div className="pillrow">
          <button type="button" className="btn" onClick={() => moveMonth(-1)}>Previous month</button>
          <button type="button" className="btn" onClick={() => { setMonth(today.slice(0, 7)); setSelected(null); }}>This month</button>
          <button type="button" className="btn" onClick={() => moveMonth(1)}>Next month</button>
        </div>
      </div>
      <div className="project-calendar" aria-label="Month calendar">
        {week.map((day) => <span key={day} className="muted small">{day}</span>)}
        {Array.from({length: monthStart.getUTCDay()}, (_, index) => <span aria-hidden key={`blank${index}`} />)}
        {dates.map((day) => {
          const events = dayEntries.get(day) ?? [];
          return <button type="button" className="calendar-day" aria-pressed={selected === day}
            aria-current={day === today ? "date" : undefined}
            aria-label={`${calendarDateLabel(day)}, ${events.length} scheduled`} key={day}
            onClick={() => setSelected(selected === day ? null : day)}>
            <span>{Number(day.slice(-2))}</span>{events.length > 0 && <span className="ws-calendar-event">
              <span>{events[0].title}</span>{events.length > 1 && <small>+{events.length - 1}</small>}
            </span>}
          </button>;
        })}
      </div>
      <div className="sectionhead"><h3>{selected ? calendarDateLabel(selected) : "Month agenda"}</h3>
        {selected && <button type="button" className="btn" onClick={() => setSelected(null)}>Show whole month</button>}</div>
      {visible.length ? <EntryList entries={visible} onOpen={onOpen} /> : <p className="muted">No scheduled items for this period.</p>}
    </section> : <section className="panel stack">
      <h3>{scope} timeline</h3>
      {dated.length ? <div className="ws-timeline">{[...timelineMonths].map(([key, group]) =>
        <section className="ws-timeline-month" key={key}><h4>{monthLabel.format(new Date(`${key}-01T00:00:00Z`))}</h4>
          <EntryList entries={group} onOpen={onOpen} /></section>
      )}</div> : <p className="muted">No dates recorded yet.</p>}
    </section>}
    <section className="panel">
      <h3>Undated work</h3>
      {undated.length ? <EntryList entries={undated} onOpen={onOpen} /> : <p className="muted">No undated tasks or milestones.</p>}
    </section>
  </div>;
}

function completionLabel(metrics: ProjectMetrics) {
  return metrics.completion.percent == null ? "No tasks yet" : `${metrics.completion.percent}% complete`;
}

export function ProjectReport({ project, metrics, entries }: {
  project: Project; metrics: ProjectMetrics; entries: ScheduleEntry[];
}) {
  const [copyStatus, setCopyStatus] = useState("");
  const upcoming = entries.filter((entry) => entry.date && entry.date >= metrics.as_of && !finished(entry)).slice(0, 8);
  const report = [
    `${project.name} — Progress report`,
    `Snapshot date: ${metrics.as_of}`,
    `Task progress: ${completionLabel(metrics)} (${metrics.completion.done} of ${metrics.completion.total} top-level tasks)`,
    `Open tasks: ${metrics.tasks.open} · Blocked: ${metrics.tasks.blocked} · Overdue: ${metrics.tasks.overdue}`,
    `Milestones complete: ${metrics.milestones.done} of ${metrics.milestones.total} · Overdue: ${metrics.milestones.overdue}`,
    `Project health: ${metrics.health.label}`,
    ...metrics.health.reasons.map((reason) => `  • ${reason}`),
    `Recorded next action: ${project.next_action || "Not set"}`,
    "",
    "Upcoming dates",
    ...(upcoming.length ? upcoming.map((entry) => `${entry.date} · ${kindLabels[entry.kind]} · ${entry.title}`) : ["No upcoming dates for open work."]),
  ].join("\n");

  async function copy() {
    try { await navigator.clipboard.writeText(report); setCopyStatus("Progress report copied."); }
    catch { setCopyStatus("Could not access the clipboard. Select and copy the report text."); }
  }
  return <section className="panel stack">
    <div className="rowbetween">
      <h3>Progress report</h3>
      <button type="button" className="btn" onClick={() => void copy()}>Copy report</button>
    </div>
    <p className="muted small">Calculated from the current project records.</p>
    <pre className="progress-report">{report}</pre>
    {copyStatus && <p role="status">{copyStatus}</p>}
  </section>;
}
