import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Requester } from "./copilot-models";
import type { SearchItem } from "./search-results";
import { WorkspaceIcon } from "./workspace-ui";

export type Command = { id: string; label: string; run: () => void };

export function CommandPalette({ api, request, shortcuts, onRecord, onClose }: {
  api: string; request: Requester; shortcuts: Command[]; onRecord: (item: SearchItem) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<{ query: string; items: SearchItem[]; failed?: boolean }>();
  const term = query.trim();
  const result = search?.query === term ? search : undefined;
  const matches = shortcuts.filter(({ label }) => label.toLowerCase().includes(term.toLowerCase()));

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    input.current?.focus();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  useEffect(() => {
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await request(`${api}/api/search?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Search failed.");
        const data = await response.json();
        if (!controller.signal.aborted) setSearch({ query: term, items: data.items.slice(0, 8) });
      } catch {
        if (!controller.signal.aborted) setSearch({ query: term, items: [], failed: true });
      }
    }, 180);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [api, request, term]);

  function choose(run: () => void) {
    onClose();
    run();
  }

  function keys(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.nativeEvent.isComposing) return;
    const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>("[data-command]") ?? []);
    if (!buttons.length) return;
    if (event.key === "Enter" && event.target === input.current) {
      event.preventDefault();
      buttons[0].click();
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const stops = [input.current, ...buttons];
      const index = stops.findIndex((element) => element === document.activeElement);
      const step = event.key === "ArrowDown" ? 1 : -1;
      stops[(index + step + stops.length) % stops.length]?.focus();
    }
  }

  return <dialog className="modal hq-dialog portfolio-dialog" aria-labelledby="commands-heading" ref={dialog}
    onCancel={(event) => { event.preventDefault(); onClose(); }} onKeyDown={keys}>
    <div className="modalhead rowbetween">
      <h2 id="commands-heading">Quick actions</h2>
      <button className="btn" type="button" onClick={onClose}>Close</button>
    </div>
    <div className="portfolio-body stack">
      <div className="ws-command-search">
        <WorkspaceIcon name="search" />
        <label className="field">Find an action or record
          <input ref={input} value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {matches.map(({ id, label, run }) => <button type="button" data-command className="btn command-row" key={id}
        onClick={() => choose(run)}>{label}</button>)}
      {term.length >= 2 && !result && <p role="status">Searching workspace…</p>}
      {result?.failed && <p role="alert">Could not search workspace records.</p>}
      {result && !result.failed && !result.items.length && !matches.length && <p role="status">No matches.</p>}
      {result?.items.map((item) => <button type="button" data-command className="btn command-row" key={`${item.entity_type}-${item.id}`}
        onClick={() => choose(() => onRecord(item))}>{item.display_title}<small>{item.entity_type}</small></button>)}
    </div>
  </dialog>;
}
