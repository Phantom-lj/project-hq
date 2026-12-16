import { useState, type FormEvent, type ReactNode } from "react";

export type View = "dashboard" | "projects" | "tasks" | "my-tasks" | "ideas" | "research" | "decisions" | "milestones" | "ai" | "copilot" | "activity" | "settings";

const navigation = [
  { view: "dashboard", label: "Overview", icon: "◫" },
  { view: "projects", label: "Projects", icon: "▦" },
  { view: "tasks", label: "Tasks", icon: "✓" },
  { view: "my-tasks", label: "My Tasks", icon: "✓" },
  { view: "ideas", label: "Knowledge", icon: "◇" },
  { view: "copilot", label: "Copilot", icon: "✦" },
  { view: "settings", label: "Settings", icon: "⚙" },
] as const;

export const knowledgeViews = [
  { view: "ideas", label: "Ideas" },
  { view: "research", label: "Research" },
  { view: "decisions", label: "Decisions" },
] as const;

export function AppShell({
  view, onNavigate, controls, workspaceName, query, onQuery, onSearch, children, showCopilot, onCommands,
}: {
  view: View;
  onNavigate: (view: View) => void;
  controls?: ReactNode;
  workspaceName: string;
  query: string;
  onQuery: (query: string) => void;
  onSearch: (event: FormEvent) => void;
  children: ReactNode;
  showCopilot: boolean;
  onCommands?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const selected = knowledgeViews.some((item) => item.view === view) ? "ideas"
    : view === "milestones" ? "projects" : view === "activity" ? "dashboard" : view;

  return (
    <div className="app hq-shell">
      <a className="skip-link" href="#workspace-content">Skip to content</a>
      <header className="hq-header">
        <div className="hq-brand">
          <span className="brandmark" aria-hidden="true">HQ</span>
          <span className="brandname">Project HQ</span>
        </div>
        {controls ?? <span className="hq-workspace-name">{workspaceName}</span>}
        <form className="searchbox" role="search" onSubmit={onSearch}>
          <input aria-label="Search workspace" placeholder="Search workspace…" value={query} onChange={(event) => onQuery(event.target.value)} />
          <button className="btn" type="submit">Search</button>
        </form>
        <button className="btn hq-menu" type="button" aria-expanded={menuOpen} aria-controls="main-navigation" onClick={() => setMenuOpen(!menuOpen)}>Menu</button>
        {onCommands && <button className="btn hq-commands" type="button" aria-haspopup="dialog"
          aria-keyshortcuts="Control+k Meta+k" onClick={onCommands}>Quick actions</button>}
      </header>
      <nav id="main-navigation" className={`sidebar hq-navigation ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
        {navigation.filter((item) => showCopilot || (item.view !== "copilot" && item.view !== "my-tasks")).map(({ view: target, label, icon }) => (
          <button key={target} className={`navitem ${selected === target ? "active" : ""}`}
            aria-current={selected === target ? "page" : undefined}
            onClick={() => { onNavigate(target); setMenuOpen(false); }}>
            <span aria-hidden="true">{icon}</span>{label}
          </button>
        ))}
      </nav>
      <main className="main content" id="workspace-content" tabIndex={-1}>{children}</main>
    </div>
  );
}
