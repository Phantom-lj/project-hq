import { useEffect, useRef, useState, type FormEvent } from "react";
import { isExternalProvider, ModelPicker, readCopilot, useCopilotModels, type Requester } from "./copilot-models";

type Item = { kind: "task" | "milestone" | "research" | "idea" | "decision"; title: string; details: string };
type Draft = { id: string; source: string; project: { title: string; details: string }; items: Item[] };
const limits = { task: 220, milestone: 220, research: 260, idea: 220, decision: 240 };

export function ProjectPlan({ api, request, initialFocus, onClose, onCreated }: {
  api: string; request: Requester; onClose: () => void; onCreated: (id: string) => void;
  initialFocus: "choose" | "ai" | "templates";
}) {
  const base = `${api}/api/project-plans`;
  const dialog = useRef<HTMLDialogElement>(null);
  const [templates, setTemplates] = useState<{ id: string; title: string }[]>([]);
  const [pending, setPending] = useState<Draft[]>([]);
  const [draft, setDraft] = useState<Draft>();
  const [excluded, setExcluded] = useState<number[]>([]);
  const [description, setDescription] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const models = useCopilotModels(api, request);
  const { choice } = models;
  const external = choice && isExternalProvider(choice.provider);

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    if (initialFocus !== "choose") element?.querySelector<HTMLElement>(`[data-plan-focus="${initialFocus}"]`)?.focus();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [initialFocus]);

  useEffect(() => {
    const controller = new AbortController();
    const init = { signal: controller.signal };
    Promise.all([
      request(`${base}/templates`, init).then(readCopilot<{ items: typeof templates }>),
      request(`${base}/drafts`, init).then(readCopilot<{ items: Draft[] }>),
    ]).then(([catalog, drafts]) => {
      if (!controller.signal.aborted) {
        setTemplates(catalog.items);
        setPending(drafts.items);
      }
    }).catch((cause: Error) => {
      if (!controller.signal.aborted) setError(cause.message);
    });
    return () => controller.abort();
  }, [base, request]);

  function review(next: Draft) {
    setExcluded([]);
    setDraft(next);
    dialog.current?.querySelector<HTMLElement>("h2")?.focus();
  }

  async function submit(path: string, method: string, body?: object) {
    setBusy(true);
    setError("");
    try {
      const response = await request(`${base}${path}`, {
        method, headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (method === "DELETE" && response.ok) {
        setPending((items) => items.filter((item) => item.id !== draft?.id));
        setDraft(undefined);
      } else if (path === "/drafts") {
        const next = await readCopilot<Draft>(response);
        setPending((items) => [next, ...items]);
        review(next);
      } else {
        const result = await readCopilot<{ project_id: string }>(response);
        onCreated(result.project_id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not finish this project plan.");
    } finally {
      setBusy(false);
    }
  }

  function generate(event: FormEvent) {
    event.preventDefault();
    if (!choice || busy || !description.trim() || (external && !consent)) return;
    void submit("/drafts", "POST", {
      description, selection: choice.managedId ? { managed_model_id: choice.managedId } : { provider: choice.provider },
      allow_external: consent,
    });
    setConsent(false);
  }

  function confirm(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    void submit(`/drafts/${draft.id}/confirm`, "POST", {
      confirmed: true, project: draft.project,
      items: draft.items.flatMap(({ title, details }, index) => excluded.includes(index) ? [] : [{ index, title, details }]),
    });
  }

  return <dialog className="modal hq-dialog portfolio-dialog" ref={dialog} aria-labelledby="plan-heading"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="modalhead rowbetween">
      <h2 id="plan-heading" tabIndex={-1}>{draft ? "Review project plan" : "Plan a project"}</h2>
      <button className="btn" type="button" onClick={onClose} disabled={busy}>Close</button>
    </div>
    <div className="portfolio-body stack">
      {error && <p className="notice hq-error" role="alert">{error}</p>}
      {busy && <p role="status">Working on your project plan…</p>}
      {draft ? <form className="stack" onSubmit={confirm}>
        <p>{draft.source} · Review the goals and records before creating the project.</p>
        <label className="field">Project name<input required maxLength={160} value={draft.project.title} disabled={busy}
          onChange={(event) => setDraft({ ...draft, project: { ...draft.project, title: event.target.value } })} /></label>
        <label className="field">Project goal<textarea maxLength={2400} value={draft.project.details} disabled={busy}
          onChange={(event) => setDraft({ ...draft, project: { ...draft.project, details: event.target.value } })} /></label>
        {draft.items.map((item, index) => {
          const included = !excluded.includes(index);
          function edit(field: "title" | "details", value: string) {
            if (!draft) return;
            setDraft({ ...draft, items: draft.items.map((entry, at) => at === index ? { ...entry, [field]: value } : entry) });
          }
          return <fieldset className="portfolio-item stack" key={index} disabled={busy}>
            <legend>{item.kind[0].toUpperCase() + item.kind.slice(1)} {index + 1}</legend>
            <label><input type="checkbox" checked={included}
              onChange={() => setExcluded(included ? [...excluded, index] : excluded.filter((at) => at !== index))} /> Include this record</label>
            <label className="field">Title<input required={included} disabled={!included} maxLength={limits[item.kind]}
              value={item.title} onChange={(event) => edit("title", event.target.value)} /></label>
            <label className="field">Details<textarea disabled={!included} maxLength={2400}
              value={item.details} onChange={(event) => edit("details", event.target.value)} /></label>
          </fieldset>;
        })}
        <div className="portfolio-actions">
          <button className="btn primary" type="submit" disabled={busy || !draft.project.title.trim()}>
            Confirm and create project ({draft.items.length - excluded.length} records)
          </button>
          <button className="btn" type="button" disabled={busy} onClick={() => void submit(`/drafts/${draft.id}`, "DELETE")}>
            Discard draft
          </button>
        </div>
      </form> : <>
        <p>Describe your project for Copilot or start from a reusable template.</p>
        {(templates.length > 0 || initialFocus === "templates") && <section className="stack">
          <h3 tabIndex={-1} data-plan-focus="templates">Templates</h3>
          <div className="portfolio-actions">{templates.map((item) => <button type="button" className="btn"
            key={item.id} disabled={busy} onClick={() => void submit("/drafts", "POST", { template_id: item.id })}>{item.title}</button>)}</div>
        </section>}
        <form className="stack" onSubmit={generate} tabIndex={-1} data-plan-focus="ai" aria-label="Generate a project plan">
          <label className="field">Describe your project<textarea required maxLength={1600} value={description}
            placeholder="Include the goal, constraints, and what a successful outcome looks like."
            disabled={busy || !choice} onChange={(event) => { setDescription(event.target.value); setConsent(false); }} /></label>
          {models.loading && <p role="status">Checking AI availability…</p>}
          {choice ? <>
            <ModelPicker choice={choice} choices={models.choices} disabled={busy}
              onChange={(key) => { models.setKey(key); setConsent(false); }} />
            {choice.provider === "simulation" && <p className="muted small">This simulator drafts a plan from your description in the browser.</p>}
            {external && <label><input type="checkbox" checked={consent} disabled={busy}
              onChange={(event) => setConsent(event.target.checked)} /> Send this description to the selected external provider.</label>}
            <button className="btn primary" disabled={busy || !description.trim() || Boolean(external && !consent)} type="submit">
              Generate plan with AI
            </button>
          </> : !models.loading && <p className="muted">AI is unavailable. You can still use templates.</p>}
        </form>
        {pending.length > 0 && <section className="stack"><h3>Unfinished drafts</h3>
          {pending.map((item) => <button className="btn" type="button" disabled={busy} key={item.id}
            onClick={() => review(item)}>Review {item.project.title}</button>)}
        </section>}
      </>}
    </div>
  </dialog>;
}
