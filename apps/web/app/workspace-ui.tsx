import type { ReactNode } from "react";

const paths = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  projects: "m3 6 9-4 9 4-9 5zM3 12l9 5 9-5M3 17l9 5 9-5",
  tasks: "M21 12a9 9 0 1 1-5-8M8 11l4 4 10-11",
  calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 11h16",
  ai: "M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3ZM19 2v6M16 5h6",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  moon: "M20 16A9 9 0 0 1 8 4a9 9 0 1 0 12 12Z",
  book: "M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15",
  activity: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2",
  settings: "M3 6h7m4 0h7M3 17h11m4 0h3M10 4h4v4h-4zM14 15h4v4h-4z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  plus: "M4 12h16M12 4v16",
  menu: "M3 6h18M3 12h18M3 18h18",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  flag: "M5 22V3l14 2-3 5 3 5-14-2",
  list: "M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2",
};

export type WorkspaceIconName = keyof typeof paths;

export function WorkspaceIcon({ name }: { name: WorkspaceIconName }) {
  return <svg className="ws-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

const projectMarks = ["projects", "book", "overview", "flag"] as const;

export function ProjectMark({ id }: { id: string }) {
  const shade = [...id].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) % 4, 0);
  return <span className="ws-project-mark" data-color={shade}><WorkspaceIcon name={projectMarks[shade]} /></span>;
}

export function HealthBadge({ label }: { label?: string }) {
  const tone = label === "Needs attention" ? "attention" : label === "On track" || label === "Complete" ? "good" : "neutral";
  return <span className="ws-health" data-tone={tone}>{label || "Health unavailable"}</span>;
}

export function WorkspacePanel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="ws-card">
    <div className="ws-panel-heading"><h2>{title}</h2>{action}</div>
    {children}
  </section>;
}
