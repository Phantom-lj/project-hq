import { useEffect, useRef, useState } from "react";
import type { Project } from "./project-list";
import type { SearchItem } from "./search-results";

export type KnowledgeKind = "research" | "decisions" | "ideas";
export type LinkKind = KnowledgeKind | "tasks" | "milestones";
type Requester = (url: string, init?: RequestInit) => Promise<Response>;
type KnowledgeRecord = { id: string; title: string; project_id?: string; status?: string;
  category?: string; kind?: string; tags?: string; summary?: string; description?: string; context?: string };
type RecordLink = { link_id: string; kind: LinkKind; id: string; title: string };
type Attachment = { id: string; filename: string; size: number };
type Details = { record: Record<string, unknown>; links: RecordLink[]; attachments: Attachment[]; bookmarked: boolean };
const labels = { research: "Research", decisions: "Decision", ideas: "Idea", tasks: "Task", milestones: "Milestone" };

export function isKnowledgeKind(value: string): value is KnowledgeKind {
  return value === "research" || value === "decisions" || value === "ideas";
}

export function isLinkKind(value: string): value is LinkKind {
  return isKnowledgeKind(value) || value === "tasks" || value === "milestones";
}

function toTags(value?: string) {
  return [...new Set((value ?? "").split(",").map((tag) => tag.trim()).filter(Boolean))];
}

async function checked(response: Response) {
  if (response.ok) return response;
  const body = await response.json().catch(() => ({}));
  throw new Error(typeof body.detail === "string" ? body.detail : "Could not complete the Knowledge Hub request.");
}

async function download(response: Response, name: string) {
  const blob = await (await checked(response)).blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function KnowledgeLibrary({ api, kind, request, rows, projects, hasWorkspace, canEdit, isOwner, revision, onOpen, onCreate, onDelete }: {
  api: string; kind: KnowledgeKind; request: Requester; rows: KnowledgeRecord[]; projects: Project[];
  hasWorkspace: boolean; canEdit: boolean; isOwner: boolean; revision: number;
  onOpen: (row: KnowledgeRecord) => void; onCreate: () => void; onDelete: (row: KnowledgeRecord) => void;
}) {
  const [query, setQuery] = useState("");
  const [project, setProject] = useState("");
  const [category, setCategory] = useState("");
  const [tag, setTag] = useState("");
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [bookmarks, setBookmarks] = useState<string[]>();
  const [bookmarkError, setBookmarkError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!hasWorkspace) return;
    const controller = new AbortController();
    request(`${api}/api/knowledge/bookmarks`, { signal: controller.signal }).then(checked).then((response) => response.json())
      .then((data: { items: { kind: KnowledgeKind; id: string }[] }) => {
        if (!controller.signal.aborted) {
          setBookmarkError(false);
          setBookmarks(data.items.filter((item) => item.kind === kind).map((item) => item.id));
        }
      }).catch(() => { if (!controller.signal.aborted) setBookmarkError(true); });
    return () => controller.abort();
  }, [api, kind, request, hasWorkspace, revision]);
  const tags = [...new Set(rows.flatMap((row) => toTags(row.tags)))].sort();
  const categories = [...new Set(rows.map((row) => row.category ?? row.kind).filter(Boolean))] as string[];
  const term = query.trim().toLowerCase();
  const matching = rows.filter((row) => (!project || (project === "unlinked" ? !row.project_id : row.project_id === project))
    && (!category || (row.category ?? row.kind) === category) && (!tag || toTags(row.tags).includes(tag))
    && (!onlyBookmarked || bookmarks?.includes(row.id))
    && (!term || [row.title, row.summary, row.description, row.context, row.tags, row.category].some((part) => part?.toLowerCase().includes(term))));
  async function exportAll() {
    setExporting(true); setError("");
    try { await download(await request(`${api}/api/knowledge/export`), "project-hq-workspace.zip"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not export the workspace."); }
    finally { setExporting(false); }
  }
  return <div className="stack">
    <div className="panel stack">
      <div className="formgrid">
        <label className="field">Filter knowledge<input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label className="field">Filter by project<select value={project} onChange={(event) => setProject(event.target.value)}>
          <option value="">All projects</option><option value="unlinked">No project</option>
          {projects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select></label>
        {categories.length > 0 && <label className="field">Filter by category<select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">All categories</option>{categories.sort().map((item) => <option key={item}>{item}</option>)}
        </select></label>}
        {tags.length > 0 && <label className="field">Filter by tag<select value={tag} onChange={(event) => setTag(event.target.value)}>
          <option value="">All tags</option>{tags.map((item) => <option key={item}>{item}</option>)}
        </select></label>}
      </div>
      <div className="pillrow">
        {hasWorkspace && <label><input type="checkbox" checked={onlyBookmarked} disabled={!bookmarks}
          onChange={(event) => setOnlyBookmarked(event.target.checked)} /> My bookmarks</label>}
        {isOwner && <button type="button" className="btn" disabled={exporting} onClick={() => void exportAll()}>
          {exporting ? "Preparing export…" : "Export workspace"}
        </button>}
      </div>
      {bookmarkError && <p role="status">Could not load bookmarks.</p>}
      {error && <p role="alert">{error}</p>}
      <span className="muted small" role="status">{matching.length} matching records</span>
    </div>
    {matching.length ? <ul className="ws-library-grid">{matching.map((row) => <li key={row.id} className="ws-card ws-note-card knowledge-row">
      <div>
        <button type="button" className="tasktitle" onClick={() => onOpen(row)}>{row.title}</button>
        <p className="muted small">{projects.find((item) => item.id === row.project_id)?.name ?? "No project"}
          {row.category || row.kind || row.status ? ` · ${row.category ?? row.kind ?? row.status}` : ""}
          {bookmarks?.includes(row.id) && " · Bookmarked"}</p>
        <p>{(row.summary ?? row.description ?? row.context ?? "").slice(0, 160)}</p>
        <div className="pillrow">{toTags(row.tags).map((item) => <span className="tag" key={item}>{item}</span>)}</div>
      </div>
      {canEdit && <button type="button" className="btn ghost" onClick={() => onDelete(row)}>Delete</button>}
    </li>)}</ul> : <section className="empty"><h2>{rows.length ? "No matching records" : "No records yet"}</h2>
      {!rows.length && canEdit && <button className="btn primary" onClick={onCreate}>Create {labels[kind].toLowerCase()}</button>}
    </section>}
  </div>;
}

export function KnowledgeDetails({ api, request, kind, id, readOnly, locked, onOpen, onBookmark }: {
  api: string; request: Requester; kind: LinkKind; id: string; readOnly: boolean; locked: boolean;
  onOpen: (kind: LinkKind, row: Record<string, unknown>) => void; onBookmark: () => void;
}) {
  const root = `${api}/api/knowledge/${kind}/${encodeURIComponent(id)}`;
  const knowledge = isKnowledgeKind(kind);
  const [data, setData] = useState<Details>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchItem[]>();
  const [notice, setNotice] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    request(`${root}/details`, { signal: controller.signal }).then(checked).then((response) => response.json())
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((cause) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [root, request]);

  async function run(action: () => Promise<void>) {
    if (busy || locked) return;
    setBusy(true); setError(""); setNotice("");
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not complete this action."); }
    finally { setBusy(false); }
  }

  async function update(path: string, method: string, body?: object) {
    return checked(await request(`${root}/${path}`, {
      method, body: body && JSON.stringify(body),
      headers: body ? { "Content-Type": "application/json" } : undefined,
    }));
  }

  function search() {
    if (!query.trim()) return;
    void run(async () => {
      const response = await checked(await request(`${api}/api/search?q=${encodeURIComponent(query.trim())}`));
      const body: { items: SearchItem[] } = await response.json();
      setResults(body.items.filter((item) => isLinkKind(item.entity_type) && !(item.entity_type === kind && item.id === id)));
    });
  }

  return <fieldset className="stack task-breakdown knowledge-details" disabled={busy || locked}>
    <legend>{knowledge ? "Bookmarks, links, and attachments" : "Related knowledge"}</legend>
    {!data && !error && <p role="status">Loading knowledge details…</p>}
    {data && <>
      {knowledge && <div className="pillrow">
        <button type="button" className="btn" aria-pressed={data.bookmarked} onClick={() => void run(async () => {
          const response = await update("bookmark", "PUT", { bookmarked: !data.bookmarked });
          const result = await response.json();
          setData({ ...data, bookmarked: result.bookmarked });
          onBookmark();
          setNotice(result.bookmarked ? "Bookmark saved." : "Bookmark removed.");
        })}>{data.bookmarked ? "Remove bookmark" : "Bookmark record"}</button>
        <button type="button" className="btn" onClick={() => void run(async () => {
          await download(await request(`${root}/markdown`), `${kind}-${id}.md`);
        })}>Download Markdown</button>
      </div>}
      <h3>Related records</h3>
      {data.links.length ? <ul className="intelligence-list">{data.links.map((link) => <li key={link.link_id} className="listline">
        <button type="button" className="tasktitle" onClick={() => void run(async () => {
          const response = await checked(await request(`${api}/api/knowledge/${link.kind}/${encodeURIComponent(link.id)}/details`));
          const body: Details = await response.json();
          onOpen(link.kind, body.record);
        })}>{link.title} · {labels[link.kind]}</button>
        {!readOnly && <button type="button" className="btn" aria-label={`Unlink ${link.title}`} onClick={() => void run(async () => {
          await update(`links/${link.link_id}`, "DELETE");
          setData({ ...data, links: data.links.filter((item) => item.link_id !== link.link_id) });
        })}>Unlink</button>}
      </li>)}</ul> : <p className="muted small">No related records yet.</p>}
      {knowledge && !readOnly && <>
        <label className="field">Find a related record<input value={query} maxLength={160}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); search(); } }} /></label>
        <div><button className="btn" type="button" disabled={!query.trim()} onClick={search}>Find records</button></div>
        {results && <ul className="intelligence-list" aria-label="Related record results">
          {results.length === 0 && <li>No matches.</li>}
          {results.map((item) => {
            const linked = data.links.some((link) => link.id === item.id && link.kind === item.entity_type);
            return <li className="listline" key={`${item.entity_type}:${item.id}`}>
              <span>{item.display_title}</span><button type="button" className="btn" disabled={linked}
                aria-label={`Link ${item.display_title}`} onClick={() => void run(async () => {
                  const response = await update("links", "POST", { kind: item.entity_type, id: item.id });
                  const link: RecordLink = await response.json();
                  setData({ ...data, links: [...data.links.filter((record) => record.link_id !== link.link_id), link] });
                })}>{linked ? "Linked" : "Link"}</button>
            </li>;
          })}
        </ul>}
      </>}
      {knowledge && <>
        <h3>Attachments</h3>
        {data.attachments.length ? <ul className="intelligence-list">{data.attachments.map((item) => <li key={item.id} className="listline">
          <span>{item.filename} · {Math.max(1, Math.ceil(item.size / 1024))} KB</span>
          <div className="pillrow">
            <button type="button" className="btn" aria-label={`Download ${item.filename}`} onClick={() => void run(async () => {
              await download(await request(`${root}/attachments/${item.id}`), item.filename);
            })}>Download</button>
            {!readOnly && <button type="button" className="btn" aria-label={`Remove ${item.filename}`} onClick={() => {
              if (window.confirm(`Remove ${item.filename}?`)) void run(async () => {
                await update(`attachments/${item.id}`, "DELETE");
                setData({ ...data, attachments: data.attachments.filter((file) => file.id !== item.id) });
              });
            }}>Remove</button>}
          </div>
        </li>)}</ul> : <p className="muted small">No attachments yet.</p>}
        {!readOnly && <><label className="field">Choose attachment
          <input ref={fileInput} type="file" accept=".pdf,.png,.jpeg,.jpg,.txt,.md" /></label>
          <p className="muted small">PDF, PNG, JPEG, plain text, or Markdown. Up to 5 MiB per file.</p>
          <div><button type="button" className="btn" onClick={() => void run(async () => {
            const file = fileInput.current?.files?.[0];
            if (!file) throw new Error("Choose a file first.");
            if (file.size > 5 * 1024 * 1024) throw new Error("Attachments may be up to 5 MiB.");
            const response = await checked(await request(`${root}/attachments?filename=${encodeURIComponent(file.name)}`, {
              method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" },
            }));
            const attachment: Attachment = await response.json();
            setData({ ...data, attachments: [...data.attachments, attachment] });
            if (fileInput.current) fileInput.current.value = "";
            setNotice("Attachment saved.");
          })}>Upload attachment</button></div></>}
      </>}
    </>}
    {busy && <p role="status">Working…</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}
