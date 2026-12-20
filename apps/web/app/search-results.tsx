export type SearchItem = Record<string, unknown> & {
  id: string;
  entity_type: "projects" | "tasks" | "ideas" | "research" | "decisions" | "milestones";
  display_title: string;
  project_id?: string;
};

export type WorkspaceSearch = {
  query: string;
  status: "loading" | "ready" | "error";
  items: SearchItem[];
};

const labels: Record<SearchItem["entity_type"], string> = {
  projects: "Project", tasks: "Task", ideas: "Idea", research: "Research", decisions: "Decision", milestones: "Milestone",
};

export function SearchResults({ result, onClose, onOpen, projectName }: {
  result: WorkspaceSearch;
  onClose: () => void;
  onOpen: (item: SearchItem) => void;
  projectName: (id: string) => string;
}) {
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Results for “{result.query}”</h1>
          {result.status === "ready" && <p className="subtitle" role="status">
            {result.items.length} {result.items.length === 1 ? "result" : "results"}
          </p>}
        </div>
        <button className="btn" onClick={onClose}>Close results</button>
      </div>
      {result.status === "loading" && <p role="status">Searching workspace…</p>}
      {result.status === "error" && <p className="notice hq-error" role="alert">Search failed. Try submitting the query again.</p>}
      {result.status === "ready" && (result.items.length ? (
        <ul className="panel search-results">
          {result.items.map((item) => (
            <li key={`${item.entity_type}-${item.id}`}>
              <button type="button" className="textbtn" onClick={() => onOpen(item)}>{item.display_title}</button>
              <div className="pillrow">
                <span className="tag">{labels[item.entity_type]}</span>
                {item.project_id && <span className="muted small">{projectName(item.project_id)}</span>}
              </div>
            </li>
          ))}
        </ul>
      ) : <div className="empty">No matching records.</div>)}
    </>
  );
}
