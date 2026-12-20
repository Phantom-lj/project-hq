import { useEffect, useState, type FormEvent } from "react";
import { copilotProviderLabels, isExternalProvider, type Provider } from "./copilot-models";
import type { Project } from "./project-list";

const kinds = {
  task: ["Task", "tasks"], milestone: ["Milestone", "milestones"], idea: ["Idea", "ideas"],
  research: ["Research", "research"], decision: ["Proposed decision", "decisions"],
  plan: ["Project plan", "research"], report: ["Report", "research"],
} as const;
type Item = { kind: keyof typeof kinds; title: string; details: string };
type Editable = Item & { selected: boolean; targetId: string };
type Target = { id: string; title: string; details: string; version: string };
export type Draft = {
  items: Item[];
  status: "draft" | "applied" | "discarded";
  receipt: { items: { id: string; operation: string; title: string }[] } | null;
};

export function CopilotProposal({ url, api, sourceProjectId, projects, provider, request, source = "reply", initialDraft, excludedId, managedId, onDraft }: {
  url: string; api: string; sourceProjectId: string; projects: Project[];
  provider: Provider;
  request: (url: string, init?: RequestInit) => Promise<Response>;
  source?: "reply" | "import";
  initialDraft?: Draft;
  excludedId?: string;
  managedId?: string;
  onDraft?: (draft: Draft) => void;
}) {
  const [draft, setDraft] = useState(initialDraft);
  const [items, setItems] = useState<Editable[]>(() =>
    initialDraft?.items.map((item) => ({ ...item, selected: false, targetId: "" })) ?? []);
  const [destination, setDestination] = useState(sourceProjectId);
  const [targets, setTargets] = useState<Record<string, Target[]>>();
  const [version, setVersion] = useState(0);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reviewing = draft?.status === "draft";
  const external = isExternalProvider(provider);

  useEffect(() => {
    if (!reviewing) return;
    const controller = new AbortController();
    request(`${api}/api/copilot/chat/proposal-targets/${encodeURIComponent(destination)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load the destination project’s records.");
        const records = await response.json();
        if (!controller.signal.aborted) setTargets(records);
      }).catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [api, request, destination, reviewing, version]);

  async function update(path: string, method: string, body?: object): Promise<Draft | undefined> {
    setError("");
    setBusy(true);
    try {
      const response = await request(url + path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "Could not process the proposal.");
      setDraft(result);
      onDraft?.(result);
      return result;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not process the proposal.");
    } finally {
      setBusy(false);
    }
  }

  async function generate() {
    if (busy || (external && !consent)) return;
    setConsent(false);
    const result = await update("", "POST", source === "import"
      ? { allow_external: consent, ...(managedId ? { managed_model_id: managedId } : { provider }) }
      : { allow_external: consent });
    if (result) setItems(result.items.map((item) => ({ ...item, selected: false, targetId: "" })));
  }

  function edit(index: number, changes: Partial<Editable>) {
    setItems((previous) => previous.map((item, position) => position === index ? { ...item, ...changes } : item));
  }

  function findTarget(item: Editable) {
    return targets?.[kinds[item.kind][1]]?.find((target) => target.id === item.targetId);
  }

  function approve(event: FormEvent) {
    event.preventDefault();
    void update("/approve", "POST", {
      destination_project_id: destination,
      confirmed: true,
      items: items.flatMap((item, index) => item.selected ? [{
        index, title: item.title, details: item.details,
        target_id: item.targetId || undefined, target_version: findTarget(item)?.version,
      }] : []),
    });
  }

  return <section className="stack proposal-preview ws-proposal" aria-label="Record proposal">
    {!draft && <>
      {external && <label className="ws-consent"><input type="checkbox" checked={consent} disabled={busy}
        onChange={(event) => setConsent(event.target.checked)} /> Send this {source === "import" ? "imported text" : "reply"} to {copilotProviderLabels[provider]} to draft records.</label>}
      <div><button type="button" className="btn" disabled={busy || (external && !consent)} onClick={() => void generate()}>
        Draft record proposals
      </button></div>
    </>}
    {reviewing && <form className="stack" onSubmit={approve}>
      <h3>Review proposed changes</h3>
      <label className="field">Destination project
        <select value={destination} disabled={busy} onChange={(event) => {
          setTargets(undefined);
          setItems((list) => list.map((item) => ({ ...item, targetId: "", selected: false })));
          setDestination(event.target.value);
        }}>
          {projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}
        </select>
      </label>
      {items.map((item, index) => {
        const existing = findTarget(item);
        return <fieldset className="panel stack proposal-item" key={index} disabled={busy}>
          <legend>{kinds[item.kind][0]}</legend>
          <label><input type="checkbox" checked={item.selected}
            onChange={(event) => edit(index, { selected: event.target.checked })} /> Include this change</label>
          <label className="field">Save as
            <select value={item.targetId} disabled={!targets} onChange={(event) => edit(index, { targetId: event.target.value })}>
              <option value="">New record</option>
              {(targets?.[kinds[item.kind][1]] ?? []).filter((target) => target.id !== excludedId).map((target) => <option value={target.id} key={target.id}>
                Update {target.title}
              </option>)}
            </select>
          </label>
          {existing && <p className="muted small">Current record: {existing.title} · {existing.details}</p>}
          <label className="field">Proposed title
            <input value={item.title} required={item.selected} maxLength={260}
              onChange={(event) => edit(index, { title: event.target.value })} />
          </label>
          <label className="field">Proposed details
            <textarea rows={3} maxLength={2400} value={item.details}
              onChange={(event) => edit(index, { details: event.target.value })} />
          </label>
        </fieldset>;
      })}
      <div className="pillrow">
        <button className="btn primary" disabled={busy || !targets || !items.some((item) => item.selected)}>Approve selected changes</button>
        <button type="button" className="btn" disabled={busy} onClick={() => {
          setTargets(undefined);
          setVersion(version + 1);
        }}>Reload destination records</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void update("", "DELETE")}>Discard proposal</button>
      </div>
    </form>}
    {busy && <p role="status">Processing proposal…</p>}
    {error && <p role="alert" className="notice hq-error">{error}</p>}
    {draft?.status === "discarded" && <p role="status">Proposal discarded.</p>}
    {draft?.receipt && <ul aria-label="Approved changes">{draft.receipt.items.map((item) => (
      <li key={item.id}>{item.title} · {item.operation}</li>
    ))}</ul>}
  </section>;
}
