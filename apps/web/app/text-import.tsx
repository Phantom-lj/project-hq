import { useEffect, useState, type FormEvent } from "react";
import { CopilotProposal, type Draft } from "./copilot-proposal";
import { ModelPicker, providerLabel, useCopilotModels, type Provider } from "./copilot-models";
import type { Project } from "./project-list";

type Import = { id: string; title: string; content: string; format: "text" | "markdown"; provider: Provider | null;
  managed_model_id: string | null; model: string | null; proposal: Draft | null };
type Requester = (url: string, init?: RequestInit) => Promise<Response>;

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Could not process the import.");
  return body;
}

export function TextImport({ api, projects, request }: { api: string; projects: Project[]; request: Requester }) {
  const [projectId, setProjectId] = useState("");
  const selected = projects.find((item) => item.id === projectId) ?? (projects.length === 1 ? projects[0] : undefined);
  if (!projects.length) return <section className="empty"><h2>No projects to import into</h2><p>Create a project first.</p></section>;
  return <section className="ws-card stack ws-import">
    <h2>Import text or Markdown</h2>
    <p className="muted">Paste plain text or Markdown. Save it as a Research record first, then decide whether to draft additional records.</p>
    <label className="field">Import project
      <select value={selected?.id ?? ""} onChange={(event) => setProjectId(event.target.value)}>
        <option value="">Choose a project</option>
        {projects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select>
    </label>
    {selected && <ProjectImports key={selected.id} api={api} projects={projects} request={request} project={selected} />}
  </section>;
}

function ProjectImports({ api, projects, request, project }: { api: string; projects: Project[]; request: Requester; project: Project }) {
  const endpoint = `${api}/api/copilot/projects/${encodeURIComponent(project.id)}/imports`;
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState<Import["format"]>("text");
  const [content, setContent] = useState("");
  const [saved, setSaved] = useState<Import>();
  const [imports, setImports] = useState<Pick<Import, "id" | "title">[]>([]);
  const models = useCopilotModels(api, request);
  const { choice } = models;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const bytes = new TextEncoder().encode(content).length;

  useEffect(() => {
    const controller = new AbortController();
    const init = { signal: controller.signal };
    request(endpoint, init).then(readJson<{ items: Pick<Import, "id" | "title">[] }>).then(({ items }) => {
      if (!controller.signal.aborted) setImports((current) => [...current, ...items.filter((item) =>
        !current.some((entry) => entry.id === item.id))]);
    }).catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [api, endpoint, request]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !title.trim() || !content.trim() || bytes > 16_000) return;
    setBusy(true);
    setError("");
    try {
      const item = await readJson<Import>(await request(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, format, content }),
      }));
      setImports((current) => [item, ...current.filter((entry) => entry.id !== item.id)]);
      setSaved(item);
      setContent("");
      setTitle("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the original.");
    } finally {
      setBusy(false);
    }
  }

  async function open(id: string) {
    setSaved(undefined);
    setError("");
    if (!id) return;
    setBusy(true);
    try {
      setSaved(await readJson<Import>(await request(`${endpoint}/${encodeURIComponent(id)}`)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open that import.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    {imports.length > 0 && <label className="field">Saved import
      <select value={saved?.id ?? ""} disabled={busy} onChange={(event) => void open(event.target.value)}>
        <option value="">New import</option>
        {imports.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
      </select>
    </label>}
    {!saved && <form className="stack" onSubmit={save}>
      <label className="field">Title <input value={title} maxLength={260} required onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="field">Format
        <select value={format} onChange={(event) => setFormat(event.target.value as Import["format"])}>
          <option value="text">Plain text</option><option value="markdown">Markdown</option>
        </select>
      </label>
      <label className="field">Original content
        <textarea rows={8} value={content} required maxLength={16_000} onChange={(event) => setContent(event.target.value)} />
      </label>
      <p className="muted small">{bytes.toLocaleString()} / 16,000 bytes. Saving uses no AI.</p>
      <div><button className="btn primary" disabled={busy || !title.trim() || !content.trim() || bytes > 16_000}>{busy ? "Saving…" : "Save original"}</button></div>
    </form>}
    {error && <p role="alert" className="notice hq-error">{error}</p>}
    {saved && <>
      <p role="status">Original saved in Research.</p>
      <details>
        <summary>View original {saved.format === "markdown" ? "Markdown" : "text"}</summary>
        <pre className="import-original">{saved.content}</pre>
      </details>
      {!saved.proposal && choice && <ModelPicker choices={models.choices} choice={choice} onChange={models.setKey} />}
      {saved.proposal && saved.provider && <p className="muted small">
        {providerLabel(saved.provider, saved.managed_model_id ? "managed" : saved.provider === "ollama" ? "local" : "custom")}
        {saved.model && ` · ${saved.model}`}
      </p>}
      {saved.proposal || choice ? <CopilotProposal
        key={`${saved.id}-${saved.managed_model_id ? `managed:${saved.managed_model_id}` : saved.provider ?? choice?.key}`}
        api={api} request={request} projects={projects}
        sourceProjectId={project.id} provider={saved.provider ?? choice?.provider ?? "ollama"}
        managedId={saved.managed_model_id ?? choice?.managedId} source="import" excludedId={saved.id}
        onDraft={(proposal) => setSaved((current) => current?.id === saved.id
          ? { ...current, provider: current.provider ?? choice?.provider ?? null,
            managed_model_id: current.proposal ? current.managed_model_id : choice?.managedId ?? null,
            model: current.model ?? choice?.model ?? null, proposal } : current)}
        initialDraft={saved.proposal ?? undefined} url={`${endpoint}/${saved.id}/proposal`} />
        : <p className="muted">{models.loading ? "Checking model availability…"
          : models.unavailable ? "Could not check model availability." : "An AI model is needed to draft optional proposals."}</p>}
    </>}
  </>;
}
