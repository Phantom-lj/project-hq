import { useState, type FormEvent } from "react";
import type { Project } from "./project-list";
import { CopilotChat } from "./copilot-chat";
import { TextImport } from "./text-import";
import { copilotProviderLabels, isExternalProvider, ModelPicker, useCopilotModels } from "./copilot-models";
import { localCalendarDate } from "./calendar-date";

const prompts = [
  ["summary", "Summarize project"],
  ["suggestions", "Suggest tasks"],
  ["priorities", "Recommend priorities"],
  ["blockers", "Analyze blockers"],
  ["briefing", "Project briefing"],
  ["daily_briefing", "Daily briefing"],
  ["risk", "Analyze project risks"],
] as const;
type Intent = typeof prompts[number][0];
const intelligencePrompts: Intent[] = ["briefing", "daily_briefing", "risk"];
type Answer = { answer: string; facts: string[];
  source: { project: string; total_tasks: number; included_tasks: string[]; included_milestones?: string[] } };

type CopilotProps = {
  api: string;
  projects: Project[];
  request: (url: string, init?: RequestInit) => Promise<Response>;
  canEdit: boolean;
};

export function Copilot(props: CopilotProps & { onBriefing?: () => void }) {
  const [mode, setMode] = useState<"chat" | "presets" | "import">("chat");
  return <div className="stack">
    <nav className="hq-subnav" aria-label="Copilot mode">
      <button className="workspace-tab" aria-current={mode === "chat" ? "page" : undefined} onClick={() => setMode("chat")}>Chat</button>
      <button className="workspace-tab" aria-current={mode === "presets" ? "page" : undefined} onClick={() => setMode("presets")}>Presets</button>
      {props.canEdit && <button className="workspace-tab" aria-current={mode === "import" ? "page" : undefined} onClick={() => setMode("import")}>Import</button>}
      {props.onBriefing && <button className="workspace-tab" onClick={props.onBriefing}>Daily briefing</button>}
    </nav>
    {mode === "chat" && <CopilotChat {...props} />}
    {mode === "presets" && <CopilotPresets {...props} />}
    {mode === "import" && props.canEdit && <TextImport {...props} />}
  </div>;
}

export function ProjectBriefing({ api, project, request, asOf }: {
  api: string; project: Project; request: CopilotProps["request"]; asOf: string;
}) {
  return <CopilotPresets api={api} projects={[project]} request={request} intelligenceOnly asOf={asOf} />;
}

function CopilotPresets({ api, projects, request, intelligenceOnly = false, asOf }: Omit<CopilotProps, "canEdit"> & {
  intelligenceOnly?: boolean; asOf?: string;
}) {
  const models = useCopilotModels(api, request);
  const { choice } = models;
  const [consent, setConsent] = useState(false);
  const [project, setProject] = useState("");
  const [intent, setIntent] = useState<Intent>(intelligenceOnly ? "daily_briefing" : "summary");
  const [result, setResult] = useState<Answer>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const projectId = projects.some((item) => item.id === project) ? project : projects.length === 1 ? projects[0].id : "";
  const external = choice && isExternalProvider(choice.provider);
  const intelligence = intelligencePrompts.includes(intent);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice || !projectId || busy || (external && !consent)) return;
    setBusy(true);
    setConsent(false);
    setError("");
    setResult(undefined);
    try {
      const response = await request(`${api}/api/copilot/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: projectId, intent, allow_external: consent,
          ...(intelligence ? { as_of: asOf ?? localCalendarDate() } : {}),
          ...(choice.managedId ? { managed_model_id: choice.managedId }
            : external ? { external_provider: choice.provider } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : "Could not generate a response.");
      }
      setResult(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reach Copilot.");
    } finally {
      setBusy(false);
    }
  }

  if (models.loading) return <p role="status" className="loading">Checking Copilot availability…</p>;
  if (!choice) return <section className="empty"><h2>{models.unavailable ? "Could not check model availability" : "No AI model is available"}</h2>
    <p>Ask a workspace owner about the available AI options.</p>
  </section>;
  if (!projects.length) return <section className="empty"><h2>No projects to analyze</h2>
    <p>Copilot will be available when this workspace has a project.</p>
  </section>;

  return (
    <div className="copilot-layout">
      <form className="panel stack" onSubmit={ask}>
        <h2>{intelligenceOnly ? "Project briefing and risks" : "Ask about a project"}</h2>
        {!intelligenceOnly && <label className="field">Project
          <select required value={projectId} disabled={busy} onChange={(event) => {
            setProject(event.target.value);
            setConsent(false);
            setResult(undefined);
            setError("");
          }}>
            <option value="">Choose a project</option>
            {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>}
        <label className="field">Request
          <select value={intent} disabled={busy} onChange={(event) => {
            setIntent(event.target.value as Intent);
            setConsent(false);
            setResult(undefined);
            setError("");
          }}>
            {prompts.filter(([value]) => !intelligenceOnly || intelligencePrompts.includes(value))
              .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <ModelPicker choices={models.choices} choice={choice} disabled={busy} onChange={(key) => {
          models.setKey(key); setConsent(false); setResult(undefined); setError("");
        }} />
        {external && <label className="ws-consent">
          <input type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.target.checked)} />
          {" "}{intelligence
            ? `Send selected project details, tasks, milestones, and calculated metrics to ${copilotProviderLabels[choice.provider]} for this request`
            : `Send the selected project context to ${copilotProviderLabels[choice.provider]} for this request`}
        </label>}
        <button className="btn primary" disabled={!projectId || busy || Boolean(external && !consent)} type="submit">{busy ? "Generating…" : "Ask Copilot"}</button>
      </form>
      <section className="panel ws-copilot-answer" aria-label="Copilot response" aria-busy={busy}>
        <h2>Response</h2>
        {busy && <p role="status">{`Generating an answer with ${copilotProviderLabels[choice.provider]}…`}</p>}
        {error && <p className="notice hq-error" role="alert">{error}</p>}
        {result ? <div>
          <h3>{intelligence ? "Calculated from project records" : "Recorded facts"}</h3>
          <ul>{result.facts.map((fact, index) => <li key={index}>{fact}</li>)}</ul>
          <h3>{choice.provider === "simulation" ? "Simulated recommendations" : intelligence ? "AI-generated recommendations" : "AI response"}</h3>
          <div className="chatbubble" role="status">{result.answer}</div>
          <p className="muted small">Review AI suggestions before using them.</p>
          <details>
            <summary>Context used</summary>
            <p>{result.source.project} · {intent === "summary" ? "Project fields and task counts"
              : `${result.source.included_tasks.length} of ${result.source.total_tasks} tasks included`}</p>
            {result.source.included_tasks.length > 0 && <ul>{result.source.included_tasks.map((title, index) => <li key={index}>{title}</li>)}</ul>}
            {result.source.included_milestones?.length ? <p>Milestones: {result.source.included_milestones.join(", ")}</p> : null}
          </details>
        </div> : !busy && !error && <p className="muted">Choose a project and a request to get started.</p>}
      </section>
    </div>
  );
}
