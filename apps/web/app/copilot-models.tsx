import { useEffect, useState } from "react";
import { aiProviderLabels } from "./ai-settings";

export const copilotProviderLabels = { ...aiProviderLabels, simulation: "Portfolio simulator" };
export type Provider = keyof typeof copilotProviderLabels;
export type Mode = "managed" | "custom" | "local" | "simulation";
export const isExternalProvider = (provider: Provider) => provider === "openai" || provider === "gemini";
export type Requester = (url: string, init?: RequestInit) => Promise<Response>;
type ProviderOptions = { default_provider: Provider; models: Partial<Record<Provider, string>> };
type ManagedModel = { id: string; provider: Exclude<Provider, "ollama">; model: string; label: string };
type ManagedCatalog = { default_model_id: string | null; items: ManagedModel[] };
export type Choice = { key: string; title: string; provider: Provider; model: string; managedId?: string };

export function providerLabel(provider: Provider, mode: Mode) {
  if (provider === "simulation") return "Simulated AI";
  if (mode === "local") return aiProviderLabels.ollama;
  return `${mode === "managed" ? "Managed" : "BYOK"} · ${aiProviderLabels[provider]}`;
}

export async function readCopilot<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Could not complete this Copilot request.");
  return body;
}

export function useCopilotModels(api: string, request: Requester) {
  const [settings, setSettings] = useState<{ options?: ProviderOptions; catalog?: ManagedCatalog }>();
  const [key, setKey] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const init = { signal: controller.signal };
    Promise.allSettled([
      request(`${api}/api/copilot/chat/providers`, init).then(readCopilot<ProviderOptions>),
      request(`${api}/api/copilot/chat/managed-models`, init).then(readCopilot<ManagedCatalog>),
    ]).then(([existing, managed]) => {
      if (!controller.signal.aborted) setSettings({
        options: existing.status === "fulfilled" ? existing.value : undefined,
        catalog: managed.status === "fulfilled" ? managed.value : undefined,
      });
    });
    return () => controller.abort();
  }, [api, request]);
  const choices: Choice[] = [
    ...(settings?.catalog?.items ?? []).map((entry) => ({
      key: `managed:${entry.id}`, provider: entry.provider, managedId: entry.id, model: entry.model,
      title: `${providerLabel(entry.provider, "managed")} · ${entry.label} (${entry.model})`,
    })),
    ...(Object.entries(settings?.options?.models ?? {}) as [Provider, string][]).map(([provider, model]) => ({
      key: provider, provider, model, title: `${providerLabel(provider, provider === "ollama" ? "local" : "custom")} · ${model}`,
    })),
  ];
  const defaultKey = settings?.catalog?.default_model_id
    ? `managed:${settings.catalog.default_model_id}` : settings?.options?.default_provider;
  return {
    choices, setKey, choice: choices.find((item) => item.key === (key || defaultKey)) ?? choices[0],
    loading: settings === undefined, unavailable: settings && (!settings.options || !settings.catalog),
  };
}

export function ModelPicker({ choices, choice, onChange, disabled = false, label = "AI model" }: {
  choices: Choice[]; choice: Choice; onChange: (key: string) => void; disabled?: boolean; label?: string;
}) {
  return <label className="field">{label}
    <select value={choice.key} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
      {choices.map((item) => <option key={item.key} value={item.key}>{item.title}</option>)}
    </select>
  </label>;
}
