import { localCalendarDate } from "../calendar-date";
import type { ProjectMetrics, ScheduleEntry } from "../project-intelligence";

export const collections = ["projects", "tasks", "milestones", "ideas", "research", "decisions"] as const;
export type Collection = typeof collections[number];
export type Fields = Record<string, string | boolean | number | null | undefined>;
export type Row = Fields & { id: string; created_at: string; updated_at: string };
export type Records = Record<Collection, Row[]>;
export type PlanItem = { kind: "task" | "milestone" | "idea" | "research" | "decision"; title: string; details: string };

export const itemCollections = { task: "tasks", milestone: "milestones", idea: "ideas", research: "research", decision: "decisions" } as const;
export const detailsFields = { projects: "description", tasks: "description", milestones: "description", ideas: "description", research: "summary", decisions: "context" } as const;
export const complete = (row: Row) => ["done", "completed"].includes(String(row.status).trim().toLowerCase());
export const nameOf = (row: Row) => String(row.title ?? row.name ?? "");
export const titleField = (collection: Collection) => collection === "projects" ? "name" : "title";

export type Activity = { id: string; summary: string; entity_type: string; action: string; created_at: string; project_id: string };

function dateAfter(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

const fixtures = [
  {
    id: "luna", name: "Project LUNA", area: "AI personal assistant",
    description: "Prototype a voice-first personal assistant that can summarize a daily agenda and request approval before taking action.",
    task: [
      ["Map the voice onboarding flow", "Done", -6], ["Evaluate transcription latency", "In Progress", 0],
      ["Test approval for calendar changes", "Blocked", -2], ["Document offline fallback behavior", "Todo", 4],
    ],
    milestone: "Voice assistant usability pilot",
    research: ["Voice interaction notes", "Use short confirmation prompts and show the interpreted action before the user approves it."],
    idea: ["Quiet-hours briefing", "Offer a text-only briefing when voice output would interrupt the user."],
    decision: ["Require approval before calendar writes", "Keep suggested changes editable before a write is issued."],
  },
  {
    id: "energy", name: "Smart Energy Monitor", area: "Embedded IoT system",
    description: "Measure household load with a low-voltage bench prototype and surface power trends in a local dashboard.",
    task: [
      ["Calibrate the current sensor", "Done", -4], ["Validate readings across load levels", "Review", 2],
      ["Reduce Wi-Fi reconnection time", "In Progress", 3], ["Design the enclosure vent layout", "Backlog", null],
    ],
    milestone: "Bench prototype validation",
    research: ["Current sensor calibration protocol", "Compare readings against a reference meter at three known loads."],
    idea: ["Flag missing telemetry", "Show sample coverage beside the power chart so a gap is never mistaken for zero usage."],
    decision: ["Buffer samples during disconnects", "Store a short rolling buffer and replay samples by timestamp after reconnecting."],
  },
  {
    id: "hq", name: "Project HQ", area: "Full-stack productivity platform",
    description: "Prepare the showcase for a project and knowledge workspace with scoped records and reviewable Copilot proposals.",
    task: [
      ["Verify workspace permissions", "Done", -8], ["Check layout on a narrow screen", "Done", -3],
      ["Review the portfolio walkthrough", "Todo", 0], ["Check static demo navigation", "In Progress", 1],
    ],
    milestone: "Portfolio walkthrough ready",
    research: ["First-use testing notes", "Test the path from opening the workspace to moving a task and finding a decision."],
    idea: ["Record a two-minute product walkthrough", "Demonstrate a template, calendar, search, and a proposal in one flow."],
    decision: ["Keep portfolio changes in the browser", "Use sample records and a separate simulator for the public showcase."],
  },
] as const;

export function createFixture() {
  const records: Records = { projects: [], tasks: [], milestones: [], ideas: [], research: [], decisions: [] };
  const activity: Activity[] = [];
  fixtures.forEach((sample, index) => {
    const stamp = `${dateAfter(-14 + index)}T12:00:00Z`;
    const row = (id: string, fields: Fields): Row => ({ id, created_at: stamp, updated_at: stamp, ...fields });
    records.projects.push(row(sample.id, { name: sample.name, area: sample.area, description: sample.description,
      status: "active", priority: "P1", target_date: dateAfter(9 + index * 3), next_action: sample.task.find(([, status]) => status !== "Done")?.[0] }));
    sample.task.forEach(([title, status, offset], position) => records.tasks.push(row(`${sample.id}-task-${position}`, {
      project_id: sample.id, title, status, priority: position === 1 ? "P1" : "P2",
      due_date: offset === null ? "" : dateAfter(offset), mine: position !== 3,
    })));
    records.milestones.push(row(`${sample.id}-milestone`, { project_id: sample.id, title: sample.milestone,
      description: "Review the evidence and record the next decision.", due_date: dateAfter(5 + index * 2), status: index === 0 ? "At Risk" : "Planned" }));
    records.ideas.push(row(`${sample.id}-idea`, { project_id: sample.id, title: sample.idea[0], description: sample.idea[1], status: "Inbox", tags: "portfolio" }));
    records.research.push(row(`${sample.id}-research`, { project_id: sample.id, title: sample.research[0], summary: sample.research[1], kind: "Report", tags: "validation" }));
    records.decisions.push(row(`${sample.id}-decision`, { project_id: sample.id, title: sample.decision[0], rationale: sample.decision[1] }));
    activity.unshift({ id: `${sample.id}-event`, project_id: sample.id, entity_type: "decisions", action: "created",
      summary: `Recorded decision: ${sample.decision[0]}`, created_at: `${dateAfter(-3 + index)}T12:00:00Z` });
  });
  return { records, activity };
}

export function projectSnapshot(records: Records, project: Row, asOf = localCalendarDate()) {
  const forProject = (kind: Collection) => records[kind].filter((row) => row.project_id === project.id);
  const tasks = forProject("tasks");
  const milestones = forProject("milestones");
  const topLevel = tasks.filter((task) => !task.parent_task_id);
  const done = topLevel.filter(complete).length;
  const openTasks = tasks.filter((task) => !complete(task));
  const openMilestones = milestones.filter((item) => !complete(item));
  const overdue = (row: Row) => Boolean(row.due_date && String(row.due_date) < asOf);
  const blocked = openTasks.filter((task) => task.status === "Blocked");
  const lateTasks = openTasks.filter(overdue);
  const lateMilestones = openMilestones.filter(overdue);
  const risks = openMilestones.filter((milestone) => milestone.status === "At Risk");
  const reasons: string[] = [];
  if (project.status === "blocked") reasons.push("Project status is Blocked.");
  if (complete(project) && (openTasks.length || openMilestones.length)) reasons.push("This project has unfinished work.");
  if (!complete(project) && project.target_date && String(project.target_date) < asOf) reasons.push("The project target has passed.");
  for (const [label, rows] of [["Blocked tasks", blocked], ["Overdue tasks", lateTasks], ["Overdue milestones", lateMilestones], ["At-risk milestones", risks]] as const) {
    if (rows.length) reasons.push(`${label} (${rows.length}): ${rows.slice(0, 3).map(nameOf).join(", ")}.`);
  }
  const metrics: ProjectMetrics = {
    as_of: asOf,
    completion: { done, total: topLevel.length, percent: topLevel.length ? Math.round(100 * done / topLevel.length) : null },
    tasks: { total: tasks.length, open: openTasks.length, blocked: blocked.length, overdue: lateTasks.length },
    milestones: { total: milestones.length, done: milestones.length - openMilestones.length, overdue: lateMilestones.length, at_risk: risks.length },
    health: { label: reasons.length ? "Needs attention" : complete(project) ? "Complete"
      : project.status === "paused" ? "On hold" : !tasks.length && !milestones.length ? "No work recorded" : "On track", reasons },
  };
  const schedule: ScheduleEntry[] = [
    ...tasks.map((item): ScheduleEntry => ({ id: item.id, kind: "task", title: nameOf(item), date: String(item.due_date || "") || null, status: String(item.status) })),
    ...milestones.map((item): ScheduleEntry => ({ id: item.id, kind: "milestone", title: nameOf(item), date: String(item.due_date || "") || null, status: String(item.status) })),
  ];
  if (project.target_date) schedule.push({ id: project.id, kind: "target", title: nameOf(project), date: String(project.target_date), status: String(project.status) });
  schedule.sort((first, second) => (first.date ?? "~").localeCompare(second.date ?? "~"));
  return {
    project: { ...project, completion: metrics.completion, completion_percent: metrics.completion.percent, health: metrics.health },
    tasks, milestones, schedule, metrics, research: forProject("research"), decisions: forProject("decisions"), ideas: forProject("ideas"),
  };
}

export function demoPlan(description: string) {
  const firstLine = description.trim().split(/[\n.!?]/)[0].replace(/^(?:plan|create|build|design)\s+(?:an?\s+)?/i, "").trim();
  const subject = firstLine.slice(0, 120).trim() || "New project";
  const title = subject.charAt(0).toUpperCase() + subject.slice(1);
  const items: PlanItem[] = [
    { kind: "task", title: `Define success criteria for ${subject}`, details: "Write down the outcome, constraints, and one way to measure success." },
    { kind: "task", title: "Review an initial prototype", details: `Test the riskiest assumption in this plan: ${description.slice(0, 280)}` },
    { kind: "milestone", title: "First review", details: "Review prototype evidence and agree on the next deliverable." },
    { kind: "research", title: "Constraints and reference material", details: "Collect the relevant examples, available tools, costs, and constraints." },
    { kind: "idea", title: "Try a small pilot", details: "Collect lightweight feedback before expanding the scope." },
    { kind: "decision", title: "Choose the initial release scope", details: "Compare the smallest useful release with one broader alternative." },
  ];
  return { project: { title, details: description }, items };
}
