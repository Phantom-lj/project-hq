import { localCalendarDate } from "../calendar-date";
import { createFixture, collections, complete, demoPlan, detailsFields, itemCollections, nameOf, projectSnapshot, titleField,
  type Activity, type Collection, type Fields, type PlanItem, type Records, type Row } from "./data";

const storageKey = "project-hq.portfolio.v1";
const model = "Demo rules";
const provider = "simulation";
const templates: { id: string; title: string; project: Plan["project"]; items: PlanItem[] }[] = [
  { id: "software", title: "Software release",
    project: { title: "Release a web application", details: "Ship a tested release and measure its first week." },
    items: [
      { kind: "task", title: "Run release smoke tests", details: "Check the main journeys on desktop and mobile." },
      { kind: "task", title: "Write the release notes", details: "Summarize changes and known limitations." },
      { kind: "milestone", title: "Release candidate ready", details: "Verify the release criteria before inviting early users." },
      { kind: "research", title: "Review rollout options", details: "Compare feature flags, staged rollout and rollback costs." },
      { kind: "idea", title: "Invite early feedback", details: "Ask a small test group to try the release." },
      { kind: "decision", title: "Choose rollback criteria", details: "Agree on the observed signals that would pause the rollout." },
    ] },
  { id: "research", title: "Research project",
    project: { title: "Run a research study", details: "Answer a focused question and share the evidence." },
    items: [
      { kind: "task", title: "Draft the research questions", details: "List assumptions and decide how to use each answer." },
      { kind: "task", title: "Run a pilot study", details: "Test the protocol with a small sample." },
      { kind: "milestone", title: "Share early findings", details: "Review the evidence and recommendations with stakeholders." },
      { kind: "research", title: "Review existing evidence", details: "Capture relevant findings and gaps." },
      { kind: "idea", title: "Compare alternative methods", details: "List faster or lower-risk ways to answer the same question." },
      { kind: "decision", title: "Choose a study method", details: "Record why the selected approach fits the question." },
    ] },
];
type Plan = ReturnType<typeof demoPlan> & { id: string; source: string; projectId?: string };
type Proposal = { status: "draft" | "applied" | "discarded"; items: PlanItem[]; receipt: { items: { id: string; title: string; operation: string }[] } | null };
type ProposalSource = { proposal: Proposal | null };
type Turn = ProposalSource & { number: number; question: string; answer: string; model: string; regenerated_from: number | null; saved_research_id: string | null };
type Thread = { id: string; project_id: string; provider: typeof provider; mode: typeof provider; title: string | null; updated_at: string; turns: Turn[] };
type Import = ProposalSource & { id: string; project_id: string; title: string; content: string; format: string; provider: typeof provider; model: string };
type Check = { id: string; title: string; completed: boolean };
type State = {
  records: Records; activity: Activity[]; plans: Plan[]; threads: Thread[]; imports: Import[]; checklists: Record<string, Check[]>;
};
type Body = Record<string, unknown>;

let initial: State | undefined;
const seed = (): State => ({ ...createFixture(), plans: [], threads: [], imports: [], checklists: {} });
const now = () => new Date().toISOString();
const makeId = () => globalThis.crypto.randomUUID();

function load(): State {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved) as State;
      if (collections.every((key) => Array.isArray(parsed.records?.[key])) &&
          Array.isArray(parsed.activity) && Array.isArray(parsed.plans) && Array.isArray(parsed.threads) &&
          Array.isArray(parsed.imports) && parsed.checklists && typeof parsed.checklists === "object") return parsed;
    }
  } catch {
    // The sample remains readable when browser storage is unavailable.
  }
  if (!initial) initial = seed();
  return structuredClone(initial);
}

function save(data: State) {
  try { localStorage.setItem(storageKey, JSON.stringify(data)); }
  catch { throw new DemoError("Your browser could not save the demo. Allow site storage or free some space, then retry.", 507); }
}

export function resetPortfolio() {
  const next = seed();
  save(next);
  initial = next;
}

class DemoError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function missing(message = "This demo item could not be found."): never {
  throw new DemoError(message, 404);
}

function text(value: unknown, limit: number, label: string) {
  if (typeof value !== "string" || !value.trim()) throw new DemoError(`Enter ${label}.`, 422);
  if (value.trim().length > limit) throw new DemoError(`${label} is too long (maximum ${limit} characters).`, 422);
  return value.trim();
}

function confirmed(body: Body) {
  if (body.confirmed !== true) throw new DemoError("Confirm the reviewed changes first.", 422);
}

function isCollection(value: string): value is Collection {
  return collections.some((name) => name === value);
}

function record(data: State, kind: Collection, id: unknown) {
  return data.records[kind].find((row) => row.id === id) ?? missing();
}

const lengths = { projects: 160, tasks: 220, milestones: 220, ideas: 220, research: 260, decisions: 240 };
const defaults: Record<Collection, Fields> = {
  projects: { status: "planning", priority: "P2", target_date: "" },
  tasks: { status: "Todo", priority: "P2", due_date: "" },
  milestones: { status: "Planned", due_date: "" },
  ideas: { status: "Inbox" }, research: { kind: "Report" }, decisions: {},
};

function addActivity(data: State, kind: Collection, row: Row, action: string) {
  data.activity.unshift({ id: makeId(), summary: `${action[0].toUpperCase() + action.slice(1)} ${nameOf(row)}`,
    entity_type: kind, action, project_id: kind === "projects" ? row.id : String(row.project_id ?? ""), created_at: now() });
  data.activity = data.activity.slice(0, 120);
}

function putRecord(data: State, kind: Collection, body: Body, existing?: Row) {
  const row: Row = existing ? { ...existing } : { ...defaults[kind], id: makeId(), created_at: now(), updated_at: now() };
  for (const [field, value] of Object.entries(body)) {
    if (["id", "created_at", "updated_at", "__proto__", "constructor", "prototype", "assign_to_me"].includes(field)) continue;
    if (value === null || ["string", "number", "boolean"].includes(typeof value)) row[field] = value as Fields[string];
  }
  row[titleField(kind)] = text(row[titleField(kind)], lengths[kind], kind === "projects" ? "a project name" : "a record title");
  if (kind === "tasks" || row.project_id) record(data, "projects", row.project_id);
  if (kind === "tasks" && row.parent_task_id) {
    const parent = record(data, "tasks", row.parent_task_id);
    if (parent.project_id !== row.project_id || parent.parent_task_id || parent.id === row.id) {
      throw new DemoError("Choose a top-level parent task from this project.", 422);
    }
  }
  if (body.assign_to_me === true) row.mine = true;
  row.updated_at = now();
  data.records[kind] = existing ? data.records[kind].map((item) => item.id === row.id ? row : item) : [row, ...data.records[kind]];
  addActivity(data, kind, row, existing ? "updated" : "created");
  return row;
}

function overview(data: State, date: string) {
  const { records, activity } = data;
  const open = records.tasks.filter((item) => !complete(item));
  return {
    as_of: date, projects_active: records.projects.filter((item) => item.status === "active").length,
    tasks_open: open.length, tasks_done: records.tasks.length - open.length,
    tasks_due_today: open.filter((item) => item.due_date === date).length,
    tasks_overdue: open.filter((item) => item.due_date && String(item.due_date) < date).length,
    ideas_inbox: records.ideas.filter((item) => item.status === "Inbox").length, research_total: records.research.length,
    projects: records.projects.map((item) => projectSnapshot(records, item, date).project),
    recent_activity: activity.slice(0, 8),
    upcoming_milestones: records.milestones.filter((item) => item.project_id && item.due_date && String(item.due_date) >= date && !complete(item))
      .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date))).slice(0, 8),
  };
}

function reply(data: State, project: Row, question: string, asOf = localCalendarDate(), alternative = false) {
  const { tasks, milestones, metrics } = projectSnapshot(data.records, project, asOf);
  const open = tasks.filter((row) => !complete(row)).sort((a, b) =>
    String(a.priority ?? "P3").localeCompare(String(b.priority ?? "P3")) ||
    String(a.due_date || "~").localeCompare(String(b.due_date || "~")));
  const milestone = milestones.filter((item) => !complete(item) && item.due_date)
    .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))[0];
  const next = open.find((item) => item.status !== "Blocked");
  const facts = [
    `${metrics.completion.done} of ${metrics.completion.total} top-level tasks complete.`,
    `${metrics.tasks.open} open, ${metrics.tasks.overdue} overdue, and ${metrics.tasks.blocked} blocked.`,
    ...(milestone ? [`Next milestone: ${nameOf(milestone)} on ${milestone.due_date}.`] : []),
  ];
  const risks = metrics.health.reasons.join(" ") || "The recorded work has no current risk flags.";
  const suggestion = next ? `Start with “${nameOf(next)}”${next.due_date ? ` (due ${next.due_date})` : ""}.` : "Review the next milestone and record any follow-up work.";
  const mode = /block|risk/i.test(question) ? risks : /priorit|next|suggest/i.test(question) ? `${suggestion} ${risks}`
    : `${facts.join(" ")} ${suggestion} ${risks}`;
  const answer = `${nameOf(project)} — ${alternative && milestone ? `Review “${nameOf(milestone)}” first. ` : ""}${mode}`;
  return { answer, facts, source: { project: nameOf(project), total_tasks: tasks.length,
    included_tasks: tasks.map(nameOf), included_milestones: milestones.map(nameOf) } };
}

function selectItems(body: Body, items: PlanItem[]) {
  if (!Array.isArray(body.items) || body.items.length > items.length) throw new DemoError("Choose valid draft records.", 422);
  const used = new Set<number>();
  return body.items.map((value: Body) => {
    const index = Number(value.index);
    if (used.has(index) || !items[index]) throw new DemoError("Choose each draft record once.", 422);
    used.add(index);
    const kind = items[index].kind;
    return { kind, title: text(value.title, lengths[itemCollections[kind]], "a record title"),
      details: String(value.details ?? "").slice(0, 2400), target: value.target_id };
  });
}

function proposalRoute(data: State, source: ProposalSource, project: Row, method: string, path: string | undefined, body: Body, content?: string) {
  if (method === "POST" && !path) {
    if (!source.proposal) {
      const snapshot = projectSnapshot(data.records, project);
      const task = snapshot.tasks.find((item) => item.status === "Blocked") ?? snapshot.tasks.find((item) => !complete(item));
      const milestone = snapshot.milestones.find((item) => !complete(item));
      const note = content?.split("\n").find((line) => /^\s*[-*]\s+/.test(line))?.replace(/^\s*[-*]\s+/, "").trim();
      source.proposal = { status: "draft", receipt: null, items: [
        { kind: "task", title: note?.slice(0, 160) || (task ? `Follow up: ${nameOf(task).slice(0, 150)}` : `Review next steps for ${nameOf(project).slice(0, 150)}`),
          details: "Confirm the next action, owner, and expected result." },
        { kind: "milestone", title: milestone ? `Readiness check: ${nameOf(milestone).slice(0, 140)}` : "Review progress with stakeholders",
          details: `Review the recorded work and open decisions for ${nameOf(project)}.` },
      ] };
    }
    return source.proposal;
  }
  const draft = source.proposal ?? missing("Draft a proposal first.");
  if (method === "DELETE" && !path && draft.status === "draft") {
    draft.status = "discarded";
    return draft;
  }
  if (method !== "POST" || path !== "approve") return missing();
  confirmed(body);
  if (draft.status === "applied") return draft;
  if (draft.status !== "draft") throw new DemoError("This proposal was discarded.", 409);
  const destination = record(data, "projects", body.destination_project_id);
  const selected = selectItems(body, draft.items);
  if (!selected.length) throw new DemoError("Select at least one change to approve.", 422);
  draft.receipt = { items: selected.map((item) => {
    const collection = itemCollections[item.kind];
    const target = item.target ? record(data, collection, item.target) : undefined;
    if (target && target.project_id !== destination.id) throw new DemoError("Choose a record in the selected destination.", 422);
    if (data.records[collection].some((row) => row.id !== target?.id && row.project_id === destination.id &&
        nameOf(row).toLowerCase() === item.title.toLowerCase())) throw new DemoError("A record already has that title in this project.", 409);
    const saved = putRecord(data, collection, { project_id: destination.id, title: item.title, [detailsFields[collection]]: item.details }, target);
    return { id: saved.id, title: item.title, operation: target ? "updated" : "created" };
  }) };
  draft.status = "applied";
  return draft;
}

function plansRoute(data: State, parts: string[], method: string, body: Body) {
  const [section, id, action] = parts;
  if (section === "templates" && method === "GET") return { items: templates.map(({ id, title }) => ({ id, title })) };
  if (section !== "drafts") return missing();
  if (!id && method === "GET") return { items: data.plans.filter((draft) => !draft.projectId) };
  if (!id && method === "POST") {
    const template = body.template_id ? templates.find((item) => item.id === body.template_id) ?? missing() : undefined;
    const content = template ? { project: template.project, items: template.items }
      : demoPlan(text(body.description, 1600, "a project description"));
    const draft = { ...content, id: makeId(), source: template ? "template" : "simulation" };
    data.plans.unshift(draft);
    return draft;
  }
  const draft = data.plans.find((item) => item.id === id) ?? missing("This plan was reset or discarded.");
  if (method === "DELETE" && !action && !draft.projectId) {
    data.plans = data.plans.filter((item) => item.id !== id);
    return null;
  }
  if (method !== "POST" || action !== "confirm") return missing();
  confirmed(body);
  if (draft.projectId) return { project_id: draft.projectId };
  const plan = body.project as Body | undefined;
  const project = putRecord(data, "projects", { name: plan?.title, description: plan?.details });
  for (const item of selectItems(body, draft.items)) {
    const collection = itemCollections[item.kind];
    if (data.records[collection].some((row) => row.project_id === project.id && nameOf(row).toLowerCase() === item.title.toLowerCase())) {
      throw new DemoError("Choose distinct record titles for this plan.", 422);
    }
    putRecord(data, collection, { project_id: project.id, title: item.title, [detailsFields[collection]]: item.details });
  }
  draft.projectId = project.id;
  return { project_id: project.id };
}

function assistRoute(data: State, parts: string[], method: string, query: URLSearchParams, body: Body) {
  const [section, action, projectId, subsection, id, resource, turnId, turnAction, proposalAction] = parts;
  if (section === "ask" && method === "POST") {
    const project = record(data, "projects", body.project_id);
    return reply(data, project, String(body.intent), typeof body.as_of === "string" ? body.as_of : undefined);
  }
  if (section === "chat" && method === "GET") {
    if (action === "providers") return { default_provider: provider, models: { simulation: model } };
    if (action === "managed-models") return { items: [], default_model_id: null };
    if (action === "proposal-targets") {
      record(data, "projects", projectId);
      return Object.fromEntries(collections.filter((kind) => kind !== "projects").map((kind) =>
        [kind, data.records[kind].filter((row) => row.project_id === projectId).map((row) =>
          ({ id: row.id, title: nameOf(row), details: row[detailsFields[kind]] ?? "", version: row.updated_at }))]));
    }
  }
  if (section === "projects" && projectId === "imports") return importsRoute(data, action, subsection, id, resource, method, body);
  if (section !== "chat" || action !== "projects" || subsection !== "threads") return missing();
  const project = record(data, "projects", projectId);
  const threads = data.threads.filter((thread) => thread.project_id === project.id);
  if (!id && method === "GET") {
    const term = (query.get("q") ?? "").trim().toLowerCase();
    return { items: threads.filter((thread) => !term || [thread.title, ...thread.turns.flatMap((turn) => [turn.question, turn.answer])]
      .some((value) => value?.toLowerCase().includes(term))) };
  }
  if (!id && method === "POST") {
    const thread: Thread = { id: makeId(), project_id: project.id, provider, mode: provider, title: null, updated_at: now(), turns: [] };
    data.threads.unshift(thread);
    return thread;
  }
  const thread = threads.find((item) => item.id === id) ?? missing("This conversation could not be found.");
  if (!resource && method === "GET") return thread;
  if (!resource && method === "PATCH") {
    thread.title = text(body.title, 120, "a conversation title");
    thread.updated_at = now();
    return thread;
  }
  if (!resource && method === "DELETE") {
    data.threads = data.threads.filter((item) => item.id !== id);
    return null;
  }
  if (resource !== "turns") return missing();
  if (!turnId && method === "POST") {
    const last = thread.turns.at(-1);
    if ((last?.number ?? 0) !== body.expected_turn) throw new DemoError("The conversation changed. Reload it before sending.", 409);
    if (thread.turns.length >= 50) throw new DemoError("Start a new conversation to continue.", 409);
    const question = body.regenerate === true && last ? last.question : text(body.question, 1600, "a question");
    const turn: Turn = { number: thread.turns.length + 1, question, answer: reply(data, project, question, undefined, body.regenerate === true).answer,
      model, regenerated_from: body.regenerate === true ? last?.number ?? null : null, saved_research_id: null, proposal: null };
    thread.turns.push(turn);
    thread.updated_at = now();
    return turn;
  }
  const turn = thread.turns.find((item) => item.number === Number(turnId)) ?? missing();
  if (turnAction === "proposal") return proposalRoute(data, turn, project, method, proposalAction, body);
  if (turnAction === "save" && method === "POST") {
    confirmed(body);
    if (turn.saved_research_id) return { id: turn.saved_research_id };
    const saved = putRecord(data, "research", { project_id: project.id, title: body.title, summary: `Simulated Copilot response\n\n${turn.answer}` });
    turn.saved_research_id = saved.id;
    return { id: saved.id };
  }
  return missing();
}

function importsRoute(data: State, projectId: string, id: string, resource: string, action: string, method: string, body: Body) {
  const project = record(data, "projects", projectId);
  const imports = data.imports.filter((item) => item.project_id === project.id);
  if (!id && method === "GET") return { items: imports.map(({ id, title }) => ({ id, title })) };
  if (!id && method === "POST") {
    const title = text(body.title, 260, "an import title");
    if (typeof body.content !== "string" || !body.content.trim()) throw new DemoError("Enter the original content.", 422);
    const content = body.content;
    if (new TextEncoder().encode(content).length > 16000) throw new DemoError("The import exceeds 16,000 bytes.", 422);
    const saved = putRecord(data, "research", { project_id: project.id, title, summary: content });
    const entry: Import = { id: saved.id, project_id: project.id, title, content, format: body.format === "markdown" ? "markdown" : "text",
      provider, model, proposal: null };
    data.imports.unshift(entry);
    return entry;
  }
  const imported = imports.find((item) => item.id === id) ?? missing();
  if (resource === "proposal") return proposalRoute(data, imported, project, method, action, body, imported.content);
  if (!resource && method === "GET") return imported;
  return missing();
}

function recordsRoute(data: State, kind: Collection, parts: string[], method: string, query: URLSearchParams, body: Body) {
  const [id, action, checkId] = parts;
  if (!id && method === "GET") return { items: kind === "tasks" && query.get("mine") === "true"
    ? data.records.tasks.filter((row) => row.mine) : data.records[kind] };
  if (!id && method === "POST") return putRecord(data, kind, body);
  const row = record(data, kind, id);
  if (kind === "projects" && action === "workspace" && method === "GET") {
    return { ...projectSnapshot(data.records, row, query.get("as_of") || undefined),
      recent_activity: data.activity.filter((item) => item.project_id === row.id) };
  }
  if (kind === "tasks" && action) {
    const checklist = data.checklists[id] ?? [];
    if (action === "details" && method === "GET") return {
      assignment: row.mine ? "mine" : "unassigned",
      parent: data.records.tasks.find((item) => item.id === row.parent_task_id) ?? null,
      subtasks: data.records.tasks.filter((item) => item.parent_task_id === id), checklist,
    };
    if (action === "my-assignment" && method === "PUT") return putRecord(data, kind, { mine: body.assigned === true }, row);
    if (action === "checklist" && method === "POST" && !checkId) {
      data.checklists[id] = [...checklist, { id: makeId(), title: text(body.title, 220, "a checklist item"), completed: false }];
      return {};
    }
    if (action === "checklist" && checkId && (method === "PATCH" || method === "DELETE")) {
      if (!checklist.some((item) => item.id === checkId)) return missing();
      data.checklists[id] = method === "DELETE" ? checklist.filter((item) => item.id !== checkId) :
        checklist.map((item) => item.id === checkId ? { ...item, completed: body.completed === true } : item);
      return {};
    }
  }
  if (action) return missing();
  if (method === "GET") return row;
  if (method === "PATCH") return putRecord(data, kind, body, row);
  if (method !== "DELETE") return missing();
  if (kind === "projects" && collections.some((collection) => data.records[collection].some((item) => item.project_id === row.id))) {
    throw new DemoError("Remove the linked tasks, milestones and knowledge records first.", 409);
  }
  if (kind === "tasks" && data.records.tasks.some((item) => item.parent_task_id === row.id ||
      String(item.depends_on || "").split(",").includes(row.id))) throw new DemoError("Remove subtasks and prerequisites that use this task first.", 409);
  data.records[kind] = data.records[kind].filter((item) => item.id !== row.id);
  if (kind === "tasks") delete data.checklists[id];
  addActivity(data, kind, row, "deleted");
  return null;
}

// This is an in-process transport for shared components. It never calls fetch.
export async function portfolioRequest(url: string, init?: RequestInit) {
  if (init?.signal?.aborted) throw new DOMException("Request cancelled.", "AbortError");
  if (!url.startsWith("/api/")) return Response.json({ detail: "This demo only supports local workspace actions." }, { status: 404 });
  const [path, rawQuery] = url.split("?", 2);
  const [section, ...parts] = path.slice(5).split("/").map(decodeURIComponent);
  const query = new URLSearchParams(rawQuery);
  const method = init?.method ?? "GET";
  try {
    const body: Body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const data = load();
    let result;
    if (isCollection(section)) result = recordsRoute(data, section, parts, method, query, body);
    else if (section === "project-plans") result = plansRoute(data, parts, method, body);
    else if (section === "copilot") result = assistRoute(data, parts, method, query, body);
    else if (section === "overview" && method === "GET") result = overview(data, query.get("as_of") || localCalendarDate());
    else if (section === "activity" && method === "GET") result = { items: data.activity };
    else if (section === "search" && method === "GET") {
      const term = (query.get("q") ?? "").trim().toLowerCase();
      result = { items: term ? collections.flatMap((collection) => data.records[collection]
        .filter((row) => [nameOf(row), row[detailsFields[collection]], row.tags, row.rationale, row.area]
          .some((value) => typeof value === "string" && value.toLowerCase().includes(term)))
        .map((row) => ({ ...row, entity_type: collection, display_title: nameOf(row) }))).slice(0, 60) : [] };
    } else return missing();
    if (method !== "GET") save(data);
    return result === null ? new Response(null, { status: 204 }) : Response.json(result);
  } catch (error) {
    return error instanceof DemoError ? Response.json({ detail: error.message }, { status: error.status }) :
      Response.json({ detail: "The demo could not process this browser request." }, { status: 400 });
  }
}
