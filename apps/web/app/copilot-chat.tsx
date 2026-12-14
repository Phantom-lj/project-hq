import { useEffect, useState, type FormEvent } from "react";
import { aiProviderLabels } from "./ai-settings";
import { CopilotProposal } from "./copilot-proposal";
import type { Project } from "./project-list";

type Provider = keyof typeof aiProviderLabels;
type ProviderOptions = { default_provider: Provider; models: Partial<Record<Provider, string>> };
type Thread = { id: string; provider: Provider; updated_at: string };
type Turn = { number: number; question: string; answer: string };
type Conversation = Thread & { turns: Turn[] };
type Requester = (url: string, init?: RequestInit) => Promise<Response>;

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Could not open Copilot chat.");
  return body;
}

export function CopilotChat({ api, projects, request, canEdit }: {
  api: string; projects: Project[]; request: Requester; canEdit: boolean;
}) {
  const [project, setProject] = useState("");
  const [options, setOptions] = useState<ProviderOptions>();
  const [error, setError] = useState("");
  const selected = projects.find((item) => item.id === project);

  useEffect(() => {
    const controller = new AbortController();
    request(`${api}/api/copilot/chat/providers`, { signal: controller.signal })
      .then(readJson<ProviderOptions>)
      .then((value) => { if (!controller.signal.aborted) setOptions(value); })
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [api, request]);

  if (!projects.length) return <section className="empty"><h2>No projects to discuss</h2><p>Create a project to use chat.</p></section>;
  return <section className="panel stack copilot-chat">
    <label className="field">Project
      <select value={selected?.id ?? ""} onChange={(event) => setProject(event.target.value)}>
        <option value="">Choose a project</option>
        {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    {error && <p role="alert" className="notice hq-error">{error}</p>}
    {selected && options && <ProjectConversation key={selected.id}
      url={`${api}/api/copilot/chat/projects/${encodeURIComponent(selected.id)}/threads`}
      options={options} request={request} api={api} project={selected} projects={projects} canEdit={canEdit} />}
  </section>;
}

function ProjectConversation({ url, options, request, api, project, projects, canEdit }: {
  url: string; options: ProviderOptions; request: Requester; api: string; project: Project;
  projects: Project[]; canEdit: boolean;
}) {
  const [threads, setThreads] = useState<Thread[]>();
  const [selected, setSelected] = useState("");
  const [conversation, setConversation] = useState<Conversation>();
  const [provider, setProvider] = useState<Provider>(options.default_provider);
  const [question, setQuestion] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const activeProvider = threads?.find((thread) => thread.id === selected)?.provider ?? provider;
  const external = activeProvider !== "ollama";
  const available = Boolean(options.models[activeProvider]);

  useEffect(() => {
    const controller = new AbortController();
    request(url, { signal: controller.signal }).then(readJson<{ items: Thread[] }>).then(({ items }) => {
      if (controller.signal.aborted) return;
      setThreads(items);
      setSelected(items[0]?.id ?? "");
    }).catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [request, url]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    request(`${url}/${selected}`, { signal: controller.signal }).then(readJson<Conversation>).then((value) => {
      if (!controller.signal.aborted) setConversation((current) =>
        current?.id === value.id && current.turns.length > value.turns.length ? current : value);
    }).catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [request, url, selected, reload]);

  function selectThread(id: string) {
    if (id === selected) return;
    setSelected(id);
    setConversation(undefined);
    setQuestion("");
    setConsent(false);
    setError("");
  }

  const post = (path: string, body: object) => request(path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const current = conversation?.id === selected ? conversation : undefined;
  const ready = !selected || Boolean(current);
  const turns = current?.turns ?? [];

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!question.trim() || !ready || !available || busy || (external && !consent)) return;
    setBusy(true);
    setError("");
    setConsent(false);
    try {
      const thread = current ?? {
        ...await readJson<Thread>(await post(url, { provider: activeProvider })), turns: [],
      };
      if (!current) {
        setConversation(thread);
        setThreads((items) => [thread, ...(items ?? [])]);
        setSelected(thread.id);
      }
      const turn = await readJson<Turn>(await post(`${url}/${thread.id}/turns`, {
        question: question.trim(), expected_turn: thread.turns.at(-1)?.number ?? 0, allow_external: consent,
      }));
      setConversation({ ...thread, turns: [...thread.turns, turn] });
      setQuestion("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send that message.");
    } finally {
      setBusy(false);
    }
  }

  if (!threads) return error ? <p role="alert" className="notice hq-error">{error}</p> : <p role="status">Opening conversation history…</p>;

  return <>
    <label className="field">Conversation
      <select value={selected} onChange={(event) => selectThread(event.target.value)} disabled={busy}>
        <option value="">New conversation</option>
        {threads.map((thread) => <option value={thread.id} key={thread.id}>
          {aiProviderLabels[thread.provider]} · {new Date(thread.updated_at).toLocaleString()}
        </option>)}
      </select>
    </label>
    {selected && <div className="pillrow">
      <button type="button" className="btn" disabled={busy} onClick={() => selectThread("")}>New conversation</button>
      <button type="button" className="btn" disabled={busy} onClick={() => { setError(""); setReload(reload + 1); }}>Reload conversation</button>
    </div>}
    {!selected && Object.keys(options.models).length > 0 && <label className="field">Provider
      <select value={provider} disabled={busy} onChange={(event) => { setProvider(event.target.value as Provider); setConsent(false); }}>
        {Object.entries(options.models).map(([name, model]) => <option key={name} value={name}>
          {aiProviderLabels[name as Provider]} · {model}
        </option>)}
      </select>
    </label>}
    {selected && <p className="muted small">{aiProviderLabels[activeProvider]}{available && ` · Current model ${options.models[activeProvider]}`}. To change provider, start a new conversation.</p>}
    <p className="muted small">History is private to this account and project. Answers use selected project, task, milestone, idea, research, and decision fields and up to three recent exchanges.</p>
    {turns.length > 0 && <ol className="copilot-transcript" aria-label="Conversation history">
      {turns.map((turn) => <li key={`${current?.id}-${turn.number}`}>
        <strong>You</strong><p>{turn.question}</p>
        <strong>Copilot · AI response</strong><p className="chatbubble">{turn.answer}</p>
        {canEdit && current && <CopilotProposal api={api} request={request} projects={projects} sourceProjectId={project.id}
          provider={activeProvider} url={`${url}/${current.id}/turns/${turn.number}/proposal`} />}
      </li>)}
    </ol>}
    {error && <p role="alert" className="notice hq-error">{error}</p>}
    {busy && <p role="status">Generating an answer…</p>}
    {!available ? <p role="status">This provider is unavailable. Saved conversations can still be read.</p>
      : turns.length >= 50 ? <p role="status">This conversation is full. Start a new conversation to continue.</p>
      : <form className="stack" onSubmit={send}>
        <label className="field">Your question
          <textarea required maxLength={1600} rows={3} value={question} disabled={busy || !ready}
            onChange={(event) => { setQuestion(event.target.value); setConsent(false); }} />
        </label>
        {external && <label><input type="checkbox" checked={consent} disabled={busy || !ready}
          onChange={(event) => setConsent(event.target.checked)} /> Send this question, selected project fields, and up to three recent exchanges to {aiProviderLabels[activeProvider]}.</label>}
        <div><button className="btn primary" disabled={!question.trim() || busy || !ready || (external && !consent)}>Send question</button></div>
      </form>}
  </>;
}
