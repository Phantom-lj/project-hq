import { useEffect, useState, type FormEvent } from "react";

export const aiProviderLabels = { ollama: "Ollama (local)", openai: "OpenAI", gemini: "Gemini" };
type Provider = keyof typeof aiProviderLabels;
type Policy = { default_provider: Provider; external_enabled: boolean };
type Settings = Policy & { providers: Record<Provider, { model: string; has_key: boolean }> };
const providers = Object.keys(aiProviderLabels) as Provider[];

export function AISettings({ api, workspaceId, request }: {
  api: string;
  workspaceId: string;
  request: (url: string, init?: RequestInit) => Promise<Response>;
}) {
  const endpoint = `${api}/api/workspaces/${workspaceId}/ai`;
  const [settings, setSettings] = useState<Settings>();
  const [policy, setPolicy] = useState<Policy>();
  const [provider, setProvider] = useState<Provider>("ollama");
  const [model, setModel] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void request(endpoint, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data: Settings = await response.json();
      if (controller.signal.aborted) return;
      setSettings(data);
      setPolicy({ default_provider: data.default_provider, external_enabled: data.external_enabled });
      setProvider(data.default_provider);
      setModel(data.providers[data.default_provider].model);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Could not open AI settings. Reopen Settings to try again.");
    });
    return () => controller.abort();
  }, [endpoint, request]);

  async function update(path: string, method: string, message: string, body?: object) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await request(endpoint + path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not update AI settings.");
      if (method !== "POST") setSettings(data);
      if (path === "") setPolicy({ default_provider: data.default_provider, external_enabled: data.external_enabled });
      setNotice(message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update AI settings.");
    } finally {
      setBusy(false);
    }
  }

  function saveProvider(event: FormEvent) {
    event.preventDefault();
    const payload = key ? { model, api_key: key } : { model };
    setKey("");
    void update(`/providers/${provider}`, "PUT", "Provider saved.", payload);
  }

  if (!settings || !policy) return <section className="panel"><h2>AI settings</h2>
    {error ? <p role="alert">{error}</p> : <p role="status">Loading AI settings…</p>}
  </section>;

  const saved = settings.providers[provider];
  const readyToTest = Boolean(saved.model && (provider === "ollama" || saved.has_key));
  return <section className="ws-ai-settings" aria-label="AI settings">
    <form className="ws-card stack" onSubmit={(event) => {
      event.preventDefault();
      void update("", "PUT", "Workspace AI settings saved.", policy);
    }}>
      <h2>Workspace AI policy</h2>
      <p className="muted">Managed models are configured by the installation administrator and need no personal API key. Custom keys and local Ollama are optional.</p>
      <label className="field">Default workspace provider
        <select value={policy.default_provider} disabled={busy} onChange={(event) => setPolicy({
          ...policy, default_provider: event.target.value as Provider,
        })}>
          {providers.map((item) => <option value={item} key={item}>{aiProviderLabels[item]}</option>)}
        </select>
      </label>
      <label className="ws-consent"><input type="checkbox" checked={policy.external_enabled} disabled={busy}
        onChange={(event) => setPolicy({ ...policy, external_enabled: event.target.checked })} /> Enable external AI</label>
      <p className="muted small">Ollama runs on your local installation. OpenAI and Gemini process requests on their servers and may use your paid API quota. Copilot asks for confirmation before sending project content externally.</p>
      <p className="muted small">Presets can send selected project and task fields. Briefings and risk analysis can also send selected milestones and calculated project metrics. Chat can send your question, up to three recent exchanges, and selected fields from the project, tasks, milestones, ideas, research, and decisions. Drafting proposals can send an AI reply or the saved text or Markdown you imported. Saving the original uses no AI.</p>
      <div><button className="btn primary" disabled={busy}>Save workspace AI settings</button></div>
    </form>
    <form className="ws-card stack" onSubmit={saveProvider}>
      <h2>Custom and local providers</h2>
      <label className="field">Configure provider
        <select value={provider} disabled={busy} onChange={(event) => {
          const selected = event.target.value as Provider;
          setProvider(selected);
          setModel(settings.providers[selected].model);
          setKey("");
          setError("");
          setNotice("");
        }}>
          {providers.map((item) => <option value={item} key={item}>{aiProviderLabels[item]}</option>)}
        </select>
      </label>
      <label className="field">Model ID
        <input value={model} onChange={(event) => setModel(event.target.value)} required maxLength={128} disabled={busy} />
      </label>
      {provider !== "ollama" && <>
        <label className="field">{saved.has_key ? "Replace API key" : "API key"}
          <input type="password" autoComplete="new-password" value={key} onChange={(event) => setKey(event.target.value)}
            maxLength={2048} disabled={busy} />
        </label>
        <p className="muted small">{saved.has_key ? "An API key is saved. Leave this blank to keep it." : "No API key saved."}</p>
      </>}
      <div className="pillrow">
        <button className="btn" disabled={busy}>Save provider</button>
        <button type="button" className="btn" disabled={busy || !readyToTest || saved.model !== model || Boolean(key)}
          onClick={() => void update(`/providers/${provider}/test`, "POST", "Connection test passed.")}>Test saved connection</button>
        {provider !== "ollama" && saved.has_key && <button type="button" className="btn" disabled={busy} onClick={() => {
          setKey("");
          void update(`/providers/${provider}/key`, "DELETE", "API key removed.");
        }}>Remove API key</button>}
      </div>
      {provider !== "ollama" && <p className="muted small">Testing sends a sample prompt without project data and may use provider quota.</p>}
    </form>
    {error && <p role="alert" className="notice hq-error ws-settings-feedback">{error}</p>}
    {notice && <p role="status" className="notice ws-settings-feedback">{notice}</p>}
  </section>;
}
