import { useEffect, useState, type FormEvent } from "react";
import type { Project } from "./project-list";
import { aiProviderLabels } from "./ai-settings";
import { CopilotChat } from "./copilot-chat";
import { TextImport } from "./text-import";

const prompts = [
  ["summary", "Summarize project"],
  ["suggestions", "Suggest tasks"],
  ["priorities", "Recommend priorities"],
  ["blockers", "Analyze blockers"],
] as const;
type Intent = typeof prompts[number][0];
type ExternalProvider = "openai" | "gemini";
type Availability = {
  enabled: boolean;
  local_enabled?: boolean;
  local_model?: string | null;
  external_provider?: ExternalProvider;
  external_model?: string;
};
type Answer = { answer: string; facts: string[]; source: { project: string; total_tasks: number; included_tasks: string[] } };

type CopilotProps = {
  api: string;
  projects: Project[];
  request: (url: string, init?: RequestInit) => Promise<Response>;
  canEdit: boolean;
};

export function Copilot(props: CopilotProps) {
  const [mode, setMode] = useState<"chat" | "presets" | "import">("chat");
  return <div className="stack">
    <nav className="hq-subnav" aria-label="Copilot mode">
      <button className="workspace-tab" aria-current={mode === "chat" ? "page" : undefined} onClick={() => setMode("chat")}>Chat</button>
      <button className="workspace-tab" aria-current={mode === "presets" ? "page" : undefined} onClick={() => setMode("presets")}>Presets</button>
      {props.canEdit && <button className="workspace-tab" aria-current={mode === "import" ? "page" : undefined} onClick={() => setMode("import")}>Import</button>}
    </nav>
    {mode === "chat" && <CopilotChat {...props} />}
    {mode === "presets" && <CopilotPresets {...props} />}
    {mode === "import" && props.canEdit && <TextImport {...props} />}
  </div>;
}

function CopilotPresets({ api, projects, request }: CopilotProps) {
  const [availability, setAvailability] = useState<Availability>();
  const [useExternal, setUseExternal] = useState(false);
  const [consent, setConsent] = useState(false);
  const [project, setProject] = useState("");
  const [intent, setIntent] = useState<Intent>("summary");
  const [result, setResult] = useState<Answer>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const projectId = projects.some((item) => item.id === project) ? project : "";
  const externalProvider = useExternal ? availability?.external_provider : undefined;

  useEffect(() => {
    const controller = new AbortController();
    request(`${api}/api/copilot/status`, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data: Availability = await response.json();
      if (!controller.signal.aborted) {
        setAvailability(data);
        setUseExternal(Boolean(data.external_provider));
      }
    }).catch(() => {
      if (!controller.signal.aborted) setError("Could not check Copilot availability. Reopen Copilot to try again.");
    });
    return () => controller.abort();
  }, [api, request]);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!projectId || busy || (externalProvider && !consent)) return;
    setBusy(true);
    setConsent(false);
    setError("");
    setResult(undefined);
    try {
      const response = await request(`${api}/api/copilot/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: projectId, intent, external_provider: externalProvider }),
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

  if (availability === undefined) return error ? <p role="alert" className="notice hq-error">{error}</p>
    : <p role="status" className="loading">Checking Copilot availability…</p>;
  if (!availability.enabled) return <section className="empty"><h2>Copilot is turned off</h2>
    <p>Use a local Ollama model or ask a workspace owner to configure an external provider.</p>
  </section>;
  if (!projects.length) return <section className="empty"><h2>No projects to analyze</h2>
    <p>Copilot will be available when this workspace has a project.</p>
  </section>;

  return (
    <div className="copilot-layout">
      <form className="panel stack" onSubmit={ask}>
        <h2>Ask about a project</h2>
        <label className="field">Project
          <select required value={projectId} disabled={busy} onChange={(event) => {
            setProject(event.target.value);
            setConsent(false);
            setResult(undefined);
            setError("");
          }}>
            <option value="">Choose a project</option>
            {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="field">Request
          <select value={intent} disabled={busy} onChange={(event) => {
            setIntent(event.target.value as Intent);
            setConsent(false);
            setResult(undefined);
            setError("");
          }}>
            {prompts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {availability.external_provider && <label className="field">Provider
          <select value={useExternal ? "external" : "local"} disabled={busy} onChange={(event) => {
            setUseExternal(event.target.value === "external");
            setConsent(false);
            setResult(undefined);
            setError("");
          }}>
            {availability.local_enabled && <option value="local">{aiProviderLabels.ollama} · {availability.local_model}</option>}
            <option value="external">{aiProviderLabels[availability.external_provider]} · {availability.external_model}</option>
          </select>
        </label>}
        {!availability.external_provider && <p className="muted small">{aiProviderLabels.ollama} · {availability.local_model}</p>}
        {externalProvider && <label>
          <input type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.target.checked)} /> Send the selected project context to {aiProviderLabels[externalProvider]} for this request
        </label>}
        <button className="btn primary" disabled={!projectId || busy || Boolean(externalProvider && !consent)} type="submit">Ask Copilot</button>
      </form>
      <section className="panel" aria-label="Copilot response" aria-busy={busy}>
        <h2>Response</h2>
        {busy && <p role="status">{externalProvider ? `Generating an answer with ${aiProviderLabels[externalProvider]}…` : "Generating an answer with local Ollama…"}</p>}
        {error && <p className="notice hq-error" role="alert">{error}</p>}
        {result ? <div>
          <h3>Recorded facts</h3>
          <ul>{result.facts.map((fact, index) => <li key={index}>{fact}</li>)}</ul>
          <h3>AI response</h3>
          <div className="chatbubble" role="status">{result.answer}</div>
          <p className="muted small">Review AI suggestions before using them.</p>
          <details>
            <summary>Context used</summary>
            <p>{result.source.project} · {intent === "summary" ? "Project fields and task counts"
              : `${result.source.included_tasks.length} of ${result.source.total_tasks} tasks included`}</p>
            {result.source.included_tasks.length > 0 && <ul>{result.source.included_tasks.map((title, index) => <li key={index}>{title}</li>)}</ul>}
          </details>
        </div> : !busy && !error && <p className="muted">Choose a project and a request to get started.</p>}
      </section>
    </div>
  );
}
