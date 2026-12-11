import { useEffect, useState, type FormEvent } from "react";
import type { Project } from "./project-list";

const prompts = [
  ["summary", "Summarize project"],
  ["suggestions", "Suggest tasks"],
  ["priorities", "Recommend priorities"],
  ["blockers", "Analyze blockers"],
] as const;
type Intent = typeof prompts[number][0];
type Answer = { answer: string; facts: string[]; source: { project: string; total_tasks: number; included_tasks: string[] } };

export function Copilot({ api, projects, request }: {
  api: string;
  projects: Project[];
  request: (url: string, init?: RequestInit) => Promise<Response>;
}) {
  const [enabled, setEnabled] = useState<boolean>();
  const [project, setProject] = useState("");
  const [intent, setIntent] = useState<Intent>("summary");
  const [result, setResult] = useState<Answer>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const projectId = projects.some((item) => item.id === project) ? project : "";

  useEffect(() => {
    const controller = new AbortController();
    request(`${api}/api/copilot/status`, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data: { enabled: boolean } = await response.json();
      if (!controller.signal.aborted) setEnabled(data.enabled);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Could not check Copilot availability. Reopen Copilot to try again.");
    });
    return () => controller.abort();
  }, [api, request]);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!projectId || busy) return;
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      const response = await request(`${api}/api/copilot/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: projectId, intent }),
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

  if (enabled === undefined) return error ? <p role="alert" className="notice hq-error">{error}</p>
    : <p role="status" className="loading">Checking Copilot availability…</p>;
  if (!enabled) return <section className="empty"><h2>Copilot is turned off</h2>
    <p>Start Project HQ with the local Copilot Compose override and download a model to enable it.</p>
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
            setResult(undefined);
            setError("");
          }}>
            {prompts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button className="btn primary" disabled={!projectId || busy} type="submit">Ask Copilot</button>
      </form>
      <section className="panel" aria-label="Copilot response" aria-busy={busy}>
        <h2>Response</h2>
        {busy && <p role="status">Generating an answer on this device…</p>}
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
