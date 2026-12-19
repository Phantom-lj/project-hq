import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { WorkspaceIcon, type WorkspaceIconName } from "./workspace-ui";
import "./workspace-core.css";
import "./workspace-detail.css";

export type View = "dashboard" | "projects" | "tasks" | "my-tasks" | "calendar" | "timeline" | "library" | "ideas" | "research" | "decisions" | "milestones" | "ai" | "copilot" | "briefing" | "activity" | "settings" | "account" | "ai-settings" | "create";

const groups: { label: string; items: { view: View; label: string; icon: WorkspaceIconName }[] }[] = [
  { label: "Workspace", items: [
    { view: "dashboard", label: "Overview", icon: "overview" },
    { view: "my-tasks", label: "My Tasks", icon: "tasks" },
    { view: "projects", label: "Projects", icon: "projects" },
    { view: "tasks", label: "Task board", icon: "tasks" },
    { view: "calendar", label: "Calendar", icon: "calendar" },
    { view: "timeline", label: "Timeline", icon: "activity" },
    { view: "milestones", label: "Milestones", icon: "calendar" },
  ] },
  { label: "Intelligence", items: [
    { view: "copilot", label: "Copilot", icon: "ai" },
    { view: "briefing", label: "Daily briefing", icon: "sun" },
  ] },
  { label: "Knowledge", items: [
    { view: "library", label: "Library", icon: "book" },
    { view: "activity", label: "Activity", icon: "activity" },
  ] },
];

export const knowledgeViews = [
  { view: "library", label: "All records" },
  { view: "ideas", label: "Ideas" },
  { view: "research", label: "Research" },
  { view: "decisions", label: "Decisions" },
] as const;

type Theme = "light" | "dark";
const themeKey = "project-hq.workspace-theme";

export function AppShell({
  view, onNavigate, switcher, account, workspaceName, crumbs, query, onQuery, onSearch, children,
  showCopilot, onCommands, onCreate,
}: {
  view: View;
  onNavigate: (view: View) => void;
  switcher?: ReactNode;
  account?: ReactNode;
  workspaceName: string;
  crumbs: { label: string; onClick?: () => void }[];
  query: string;
  onQuery: (query: string) => void;
  onSearch: (event: FormEvent) => void;
  children: ReactNode;
  showCopilot: boolean;
  onCommands?: () => void;
  onCreate?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState<Theme>("dark");
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const selected = knowledgeViews.some((item) => item.view === view) ? "library"
    : view === "account" || view === "ai-settings" ? "settings" : view;

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Browser storage becomes available after hydration.
      if (localStorage.getItem(themeKey) === "light") setTheme("light");
    } catch {}
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const dialog = drawer.current;
    const trigger = menuButton.current;
    dialog?.showModal();
    const viewport = window.matchMedia("(max-width: 850px)");
    const closeOnDesktop = () => { if (!viewport.matches) setMenuOpen(false); };
    viewport.addEventListener("change", closeOnDesktop);
    return () => {
      viewport.removeEventListener("change", closeOnDesktop);
      dialog?.close();
      trigger?.focus();
    };
  }, [menuOpen]);

  function switchTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try { localStorage.setItem(themeKey, next); } catch {}
  }

  function navigate(target: View) {
    setMenuOpen(false);
    onNavigate(target);
  }

  const logo = <button className="ws-brand" type="button" onClick={() => navigate("dashboard")} aria-label="Project HQ overview">
    <Image src={`/hq/logo-on-${theme}.svg`} width={152} height={29} alt="" priority />
  </button>;
  const menu = <>{logo}
    <div className="ws-switcher">{switcher ?? <span>{workspaceName}</span>}</div>
    <nav aria-label="Main navigation" className="ws-nav">
      {groups.map(({ label, items }) => (label !== "Intelligence" || showCopilot) && <div className="ws-nav-group" key={label}>
        <span className="ws-nav-label">{label}</span>
        {items.filter(({ view }) => showCopilot || view !== "my-tasks").map(({ view: target, label, icon }) =>
          <button key={target} className="ws-nav-link" aria-current={selected === target ? "page" : undefined} onClick={() => navigate(target)}>
            <WorkspaceIcon name={icon} />{label}
          </button>)}
      </div>)}
      <button className="ws-nav-link ws-settings" aria-current={selected === "settings" ? "page" : undefined} onClick={() => navigate("settings")}>
        <WorkspaceIcon name="settings" />Settings
      </button>
    </nav>
  </>;

  return <div className="ws-shell" data-theme={theme} data-collapsed={collapsed}>
    <a className="skip-link" href="#workspace-content">Skip to content</a>
    {!menuOpen && <aside className="ws-sidebar">{menu}</aside>}
    {menuOpen && <dialog className="ws-drawer" ref={drawer} aria-label="Workspace navigation"
      onCancel={(event) => { event.preventDefault(); setMenuOpen(false); }}>
      <button className="btn ws-close-drawer" type="button" onClick={() => setMenuOpen(false)}>Close menu</button>
      {menu}
    </dialog>}
    <div className="ws-main">
      <header className="ws-header">
        <button className="btn ws-desktop-toggle ws-icon-button" type="button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><WorkspaceIcon name="menu" /></button>
        <button className="btn ws-mobile-toggle ws-icon-button" type="button" ref={menuButton} aria-label="Open menu"
          aria-haspopup="dialog" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><WorkspaceIcon name="menu" /></button>
        <nav className="ws-breadcrumb" aria-label="Breadcrumb">
          {crumbs.map(({ label, onClick }, index) => onClick
            ? <button className="textbtn" key={index} onClick={onClick}>{label}</button>
            : <span key={index} aria-current={index === crumbs.length - 1 ? "page" : undefined}>{label}</span>)}
        </nav>
        <form className="ws-search" role="search" onSubmit={onSearch}>
          <WorkspaceIcon name="search" /><input aria-label="Search workspace" placeholder="Search workspace…" value={query} onChange={(event) => onQuery(event.target.value)} />
          <button className="textbtn" type="submit">Search</button>
        </form>
        {onCommands && <button className="btn ws-icon-button ws-command-trigger" type="button" aria-label="Quick actions" aria-haspopup="dialog"
          aria-keyshortcuts="Control+k Meta+k" onClick={onCommands}><WorkspaceIcon name="search" /><kbd>Ctrl K</kbd></button>}
        {onCreate && <button className="btn primary ws-create-trigger" onClick={onCreate}><WorkspaceIcon name="plus" />Create</button>}
        <button className="btn ws-icon-button" type="button" aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          onClick={switchTheme}><WorkspaceIcon name={theme === "dark" ? "sun" : "moon"} /></button>
        {account}
      </header>
      <main className="ws-content" id="workspace-content" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}
