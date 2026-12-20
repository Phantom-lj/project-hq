import { useEffect, useState, type FormEvent } from "react";
import { copilotProviderLabels, isExternalProvider, ModelPicker, providerLabel, readCopilot, useCopilotModels, type Mode, type Provider, type Requester } from "./copilot-models";
import { CopilotProposal, type Draft } from "./copilot-proposal";
import type { Project } from "./project-list";
import { WorkspaceIcon } from "./workspace-ui";

type Thread = {
  id: string; provider: Provider; updated_at: string; title: string | null;
  mode: Mode; managed_model_id: string | null; managed_model: string | null;
};
type Turn = {
  number: number; question: string; answer: string; model: string | null;
  regenerated_from: number | null; saved_research_id: string | null; proposal?: Draft | null;
};
type Conversation = Thread & { turns: Turn[] };

function jsonRequest(method: string, body: object): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

function threadLabel(thread: Thread) {
  return [thread.title, providerLabel(thread.provider, thread.mode),
    new Date(thread.updated_at).toLocaleString()].filter(Boolean).join(" · ");
}

export function CopilotChat({ api, projects, request, canEdit }: {
  api: string; projects: Project[]; request: Requester; canEdit: boolean;
}) {
  const [project, setProject] = useState("");
  const selected = projects.find((item) => item.id === project) ?? (projects.length === 1 ? projects[0] : undefined);
  if (!projects.length) return <section className="empty"><h2>No projects to discuss</h2><p>Create a project to use chat.</p></section>;
  return <section className="stack copilot-chat">
    <label className="field ws-project-filter">Project
      <select value={selected?.id ?? ""} onChange={(event) => setProject(event.target.value)}>
        <option value="">Choose a project</option>
        {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    {selected ? <ProjectConversation key={selected.id}
      url={`${api}/api/copilot/chat/projects/${encodeURIComponent(selected.id)}/threads`}
      request={request} api={api} project={selected} projects={projects} canEdit={canEdit} />
      : <section className="ws-card ws-empty"><h2>Choose a project</h2><p>Copilot uses records from the project you select.</p></section>}
  </section>;
}

function ProjectConversation({ url, request, api, project, projects, canEdit }: {
  url: string; request: Requester; api: string; project: Project; projects: Project[]; canEdit: boolean;
}) {
  const models = useCopilotModels(api, request);
  const { choice } = models;
  const [threads, setThreads] = useState<Thread[]>();
  const [selected, setSelected] = useState("");
  const [conversation, setConversation] = useState<Conversation>();
  const [question, setQuestion] = useState("");
  const [consent, setConsent] = useState(false);
  const [action, setAction] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Thread[]>();
  const [searchTerm, setSearchTerm] = useState("");
  const [title, setTitle] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const busy = Boolean(action);
  const current = conversation?.id === selected ? conversation : undefined;
  const selectedThread = threads?.find((thread) => thread.id === selected);
  const activeProvider = selectedThread?.provider ?? choice?.provider ?? "ollama";
  const external = isExternalProvider(activeProvider);
  const available = selectedThread?.mode === "managed"
    ? models.choices.some((entry) => entry.managedId === selectedThread.managed_model_id
      && entry.provider === activeProvider && entry.model === selectedThread.managed_model)
    : selectedThread ? models.choices.some((entry) => !entry.managedId && entry.provider === activeProvider) : Boolean(choice);
  const turns = current?.turns ?? [];

  useEffect(() => {
    const controller = new AbortController();
    request(`${url}?include_managed=true`, { signal: controller.signal })
      .then(readCopilot<{ items: Thread[] }>).then(({ items }) => {
        if (controller.signal.aborted) return;
        setThreads(items);
        setSelected(items[0]?.id ?? "");
      }).catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [request, url]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    request(`${url}/${selected}`, { signal: controller.signal }).then(readCopilot<Conversation>).then((value) => {
      if (!controller.signal.aborted) setConversation((previous) =>
        previous?.id === value.id && previous.turns.length > value.turns.length ? previous : value);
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
    setTitle(undefined);
    setConfirmDelete(false);
  }

  async function run(label: string, callback: () => Promise<void>) {
    if (busy) return;
    setAction(label);
    setError("");
    try { await callback(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not complete this Copilot request."); }
    finally { setAction(""); }
  }

  async function send(regenerate = false) {
    if (busy || !available || (selected && !current) || (external && !consent)) return;
    if (regenerate ? !current?.turns.length : !question.trim()) return;
    if (!current && !choice) return;
    setConsent(false);
    await run(regenerate ? "Regenerating the last response…" : "Generating an answer…", async () => {
      const thread = current ?? {
        ...await readCopilot<Thread>(await request(url, jsonRequest("POST", choice?.managedId
          ? { managed_model_id: choice.managedId } : { provider: activeProvider }))), turns: [],
      };
      if (!current) {
        setConversation(thread);
        setThreads((items) => [thread, ...(items ?? [])]);
        setSelected(thread.id);
      }
      const turn = await readCopilot<Turn>(await request(`${url}/${thread.id}/turns`, jsonRequest("POST", {
        ...(regenerate ? { regenerate: true } : { question: question.trim() }),
        expected_turn: thread.turns.at(-1)?.number ?? 0, allow_external: consent,
      })));
      setConversation((previous) => ({
        ...thread, turns: [...(previous?.id === thread.id ? previous.turns : thread.turns), turn],
      }));
      setQuestion("");
    });
  }

  function findConversations(event: FormEvent) {
    event.preventDefault();
    const term = search.trim();
    if (!term) { setSearchResults(undefined); setSearchTerm(""); return; }
    void run("Searching conversations…", async () => {
      const result = await readCopilot<{ items: Thread[] }>(await request(
        `${url}?include_managed=true&q=${encodeURIComponent(term)}`));
      setSearchResults(result.items);
      setSearchTerm(term);
    });
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    if (!selected || !title?.trim()) return;
    void run("Renaming conversation…", async () => {
      const renamed = await readCopilot<Thread>(await request(`${url}/${selected}`, jsonRequest("PATCH", { title })));
      const replace = (items?: Thread[]) => items?.map((item) => item.id === renamed.id ? renamed : item);
      setThreads(replace);
      setSearchResults(replace);
      setTitle(undefined);
    });
  }

  function remove() {
    void run("Deleting conversation…", async () => {
      const response = await request(`${url}/${selected}`, { method: "DELETE" });
      if (!response.ok) await readCopilot(response);
      setThreads((items) => items?.filter((item) => item.id !== selected));
      setSearchResults((items) => items?.filter((item) => item.id !== selected));
      selectThread("");
    });
  }

  function updateTurn(number: number, changes: Partial<Turn>) {
    setConversation((previous) => previous && {
      ...previous, turns: previous.turns.map((turn) => turn.number === number ? { ...turn, ...changes } : turn),
    });
  }

  if (!threads) return error ? <p role="alert" className="notice hq-error">{error}</p> : <p role="status">Opening conversation history…</p>;
  return <div className="ws-chat-layout">
    <aside className="ws-card stack ws-chat-history" aria-label="Conversation controls">
    <h2>Conversations</h2>
    <label className="field">Conversation
      <select value={selected} onChange={(event) => selectThread(event.target.value)} disabled={busy}>
        <option value="">New conversation</option>
        {threads.map((thread) => <option value={thread.id} key={thread.id}>{threadLabel(thread)}</option>)}
      </select>
    </label>
    {threads.length > 0 && <form className="stack" onSubmit={findConversations}>
      <label className="field">Search conversations
        <input value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <div className="pillrow">
        <button className="btn" disabled={busy || !search.trim()}>Search history</button>
        {searchResults && <button type="button" className="btn" onClick={() => {
          setSearch(""); setSearchResults(undefined); setSearchTerm("");
        }}>Clear search</button>}
      </div>
      {searchResults && <div aria-label="Conversation search results">
        <p role="status">{searchResults.length} matching conversations for “{searchTerm}”</p>
        {searchResults.map((thread) => <button type="button" className="btn" key={thread.id}
          disabled={busy} onClick={() => selectThread(thread.id)}>{threadLabel(thread)}</button>)}
      </div>}
    </form>}
    {selected && <div className="pillrow">
      <button type="button" className="btn" disabled={busy} onClick={() => selectThread("")}>New conversation</button>
      <button type="button" className="btn" disabled={busy} onClick={() => { setError(""); setReload(reload + 1); }}>Reload conversation</button>
      <button type="button" className="btn" disabled={busy} onClick={() => { setTitle(selectedThread?.title ?? ""); setConfirmDelete(false); }}>Rename conversation</button>
      <button type="button" className="btn" disabled={busy} onClick={() => { setConfirmDelete(true); setTitle(undefined); }}>Delete conversation</button>
    </div>}
    {title !== undefined && <form className="stack" onSubmit={rename}>
      <label className="field">Conversation title
        <input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <div className="pillrow">
        <button className="btn primary" disabled={busy || !title.trim()}>Save title</button>
        <button type="button" className="btn" disabled={busy} onClick={() => setTitle(undefined)}>Cancel rename</button>
      </div>
    </form>}
    {confirmDelete && <div className="notice stack">
      <p>Delete this conversation and its proposals? Records already saved to the project will be kept.</p>
      <div className="pillrow">
        <button type="button" className="btn" disabled={busy} onClick={remove}>Confirm deletion</button>
        <button type="button" className="btn" disabled={busy} onClick={() => setConfirmDelete(false)}>Keep conversation</button>
      </div>
    </div>}
    </aside>
    <section className="ws-card stack ws-chat-main" aria-label="Project conversation" aria-busy={busy}>
    <div className="ws-chat-heading"><span className="ws-project-mark"><WorkspaceIcon name="ai" /></span>
      <div><h2>{selectedThread?.title || "What should we work on?"}</h2><span className="muted small">{project.name}</span></div>
    </div>
    {!selected && choice && <ModelPicker choices={models.choices} choice={choice} disabled={busy}
      onChange={(key) => { models.setKey(key); setConsent(false); }} />}
    {selectedThread && <p className="muted small">{providerLabel(activeProvider, selectedThread.mode)}
      {selectedThread.managed_model && ` · ${selectedThread.managed_model}`}.
      {activeProvider !== "simulation" && " Start a new conversation to change access mode or model."}</p>}
    {activeProvider === "ollama" && available && <p className="muted small">Ollama runs on this Project HQ installation.</p>}
    <p className="muted small">{activeProvider === "simulation"
      ? "The simulator uses this demo project’s records. Conversation history stays in this browser."
      : "History is private to your account and project. Answers use selected project records and up to three recent exchanges."}</p>
    {turns.length > 0 && <ol className="copilot-transcript" aria-label="Conversation history">
      {turns.map((turn) => <li key={`${current?.id}-${turn.number}`}>
        <div className="ws-chat-question"><strong>You</strong><p>{turn.question}</p></div>
        <strong>{activeProvider === "simulation" ? "Copilot · Simulated response" : turn.regenerated_from ? "Copilot · Regenerated response" : "Copilot · AI response"}</strong>
        {turn.model && <span className="muted small"> · {turn.model}</span>}
        <p className="chatbubble">{turn.answer}</p>
        {current && <ReplyActions turn={turn} canEdit={canEdit} busy={busy}
          request={request} url={`${url}/${current.id}/turns/${turn.number}`}
          onSaved={(id) => updateTurn(turn.number, { saved_research_id: id })} />}
        {canEdit && current && (available || turn.proposal) && <CopilotProposal
          api={api} request={request} projects={projects} sourceProjectId={project.id} provider={activeProvider}
          initialDraft={turn.proposal ?? undefined} onDraft={(proposal) => updateTurn(turn.number, { proposal })}
          url={`${url}/${current.id}/turns/${turn.number}/proposal`} />}
      </li>)}
    </ol>}
    {error && <p role="alert" className="notice hq-error">{error}</p>}
    {action && <p role="status">{action}</p>}
    {models.loading ? <p role="status">Checking model availability…</p>
      : !available ? <p role="status">{models.unavailable ? "Could not check all model choices." : "This AI model is unavailable."} Saved conversations can still be read.</p>
      : selected && !current ? <p role="status">Loading conversation…</p>
      : turns.length >= 50 ? <p role="status">This conversation is full. Start a new conversation to continue.</p>
      : <form className="stack ws-chat-composer" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <label className="field">Your question
          <textarea placeholder="Ask about this project…" maxLength={1600} rows={3} value={question} disabled={busy}
            onChange={(event) => { setQuestion(event.target.value); setConsent(false); }} />
        </label>
        {external && <label className="ws-consent"><input type="checkbox" checked={consent} disabled={busy}
          onChange={(event) => setConsent(event.target.checked)} /> Send the question, selected project records, and up to three recent exchanges to {copilotProviderLabels[activeProvider]} for external processing.</label>}
        <div className="pillrow">
          <button className="btn primary" disabled={!question.trim() || busy || (external && !consent)}>{busy ? "Working…" : "Send question"}</button>
          {turns.length > 0 && <button type="button" className="btn" disabled={Boolean(question.trim()) || busy || (external && !consent)}
            onClick={() => void send(true)}>Regenerate last response</button>}
        </div>
      </form>}
    </section>
  </div>;
}

function ReplyActions({ turn, canEdit, busy, request, url, onSaved }: {
  turn: Turn; canEdit: boolean; busy: boolean; request: Requester; url: string; onSaved: (id: string) => void;
}) {
  const [title, setTitle] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  async function copy() {
    setStatus(""); setError("");
    try { await navigator.clipboard.writeText(turn.answer); setStatus("Response copied."); }
    catch { setError("Could not access the clipboard. You can select and copy the response text."); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || !title?.trim()) return;
    setSaving(true); setError("");
    try {
      const record = await readCopilot<{ id: string }>(await request(`${url}/save`, jsonRequest("POST", {
        title, confirmed: true,
      })));
      onSaved(record.id);
      setTitle(undefined);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save this response."); }
    finally { setSaving(false); }
  }
  return <div className="stack">
    <div className="pillrow">
      <button type="button" className="btn" onClick={() => void copy()}>Copy response</button>
      {canEdit && !turn.saved_research_id && title === undefined && <button type="button" className="btn"
        disabled={busy} onClick={() => setTitle("Copilot response")}>Save response to project</button>}
    </div>
    {title !== undefined && <form className="stack" onSubmit={save}>
      <label className="field">Research title
        <input required maxLength={260} value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <div className="pillrow">
        <button className="btn primary" disabled={saving || !title.trim()}>{saving ? "Saving…" : "Save as Research"}</button>
        <button type="button" className="btn" disabled={saving} onClick={() => setTitle(undefined)}>Cancel save</button>
      </div>
    </form>}
    {turn.saved_research_id && <p role="status">Saved in Research as an AI response.</p>}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
