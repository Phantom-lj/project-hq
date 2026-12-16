import type { View } from "./app-shell";

export const projectTabs = ["Overview", "Tasks", "Schedule", "Milestones", "Report", "Briefing", "Research", "Decisions"] as const;
export type ProjectTab = typeof projectTabs[number];

export type Destination = {
  workspaceId: string | null;
  page: View;
  projectId: string;
  tab: ProjectTab;
};

const views: View[] = ["dashboard", "projects", "tasks", "my-tasks", "ideas", "research", "decisions", "milestones", "ai", "copilot", "activity", "settings"];

export function readDestination(): Destination {
  const params = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const workspaceId = params.get("workspace");
  const projectId = params.get("project") ?? "";
  const page = projectId ? "projects" : views.find((view) => view === params.get("view")) ?? "dashboard";
  const tab = projectTabs.find((item) => item.toLowerCase() === params.get("tab")) ?? "Overview";
  return { workspaceId, page, projectId, tab };
}

export function destinationUrl(destination: Destination): URL {
  const url = new URL(window.location.href);
  const { searchParams } = url;
  for (const key of ["workspace", "view", "project", "tab"]) searchParams.delete(key);
  if (destination.workspaceId !== null) searchParams.set("workspace", destination.workspaceId);
  if (destination.page !== "dashboard") searchParams.set("view", destination.page);
  if (destination.projectId) {
    searchParams.set("project", destination.projectId);
    if (destination.tab !== "Overview") searchParams.set("tab", destination.tab.toLowerCase());
  }
  return url;
}
