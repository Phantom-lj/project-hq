"use client";

import { type FormEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppShell, knowledgeViews, type View } from "./app-shell";
import { Copilot, ProjectBriefing } from "./copilot";
import { CommandPalette, type Command } from "./command-palette";
import { AISettings } from "./ai-settings";
import { ProjectTasks } from "./project-tasks";
import { ProjectList, ProjectProgress, type Project } from "./project-list";
import { ProjectCreation } from "./project-creation";
import { WorkspaceDashboard, type WorkspaceSummary } from "./workspace-dashboard";
import { WorkspaceActivity, WorkspaceBriefing, WorkspaceLibrary, WorkspaceSchedule } from "./workspace-views";
import { HealthBadge, ProjectMark, WorkspaceIcon, WorkspacePanel } from "./workspace-ui";
import { ProjectPlan } from "./project-plan";
import { ProjectOverview, ProjectReport, ProjectSchedule, type ScheduleEntry } from "./project-intelligence";
import { calendarDateLabel, localCalendarDate } from "./calendar-date";
import { TaskBoard, type Task } from "./task-board";
import { MyTasks } from "./my-tasks";
import { TaskBreakdown } from "./task-breakdown";
import { KnowledgeDetails, KnowledgeLibrary, isKnowledgeKind, isLinkKind, type LinkKind } from "./knowledge-hub";
import { RecordModal, configs } from "./record-editor";
import { SearchResults, type SearchItem, type WorkspaceSearch } from "./search-results";
import { IdentityGate } from "./identity";
import { destinationUrl, projectTabs, readDestination, type Destination, type ProjectTab } from "./navigation";
import type { Workspace, WorkspaceChrome, WorkspaceStart } from "./workspaces";
import { portfolioMode, portfolioRepository } from "./portfolio-mode";
import { ProjectLanding } from "./landing/project-landing";
import { portfolioRequest, resetPortfolio } from "./portfolio/adapter";

const API = process.env.NEXT_PUBLIC_API_URL ?? "";
const demoWorkspace: Workspace = { id: "portfolio", name: "Portfolio workspace", role: "owner" };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- The shared legacy editor accepts varying API record shapes.
type AnyRow = Record<string, any>;
const titles: Record<View, string> = {
 dashboard:"Overview", projects:"Projects", tasks:"Tasks", "my-tasks":"My Tasks", calendar:"Calendar", timeline:"Timeline",
 library:"Library", ideas:"Ideas", research:"Research", decisions:"Decisions", milestones:"Milestones", ai:"Local assistant",
 copilot:"Copilot", briefing:"Daily briefing", activity:"Activity", settings:"Settings", account:"Account", "ai-settings":"AI settings", create:"New project",
};
const descriptions: Partial<Record<View,string>> = {
 dashboard:"See what is underway and what needs your attention.", projects:"Track progress and open project details.",
 tasks:"Plan work and move tasks through the board.", "my-tasks":"See your assignments across projects in this workspace.", ideas:"Capture ideas, collect research, and record decisions.",
 research:"Capture ideas, collect research, and record decisions.", decisions:"Capture ideas, collect research, and record decisions.",
 milestones:"Keep track of important dates across projects.", ai:"Get suggestions from the workspace’s existing planning rules.",
 calendar:"View deadlines, milestones and project targets across the workspace.", timeline:"See dated work in chronological order.",
 library:"Find the research, ideas and decisions behind your projects.",
 copilot:"Chat about a project with local Ollama or a configured external provider. Review and approve any suggested record changes before saving.",
};
function safeDate(value: unknown){if(!value)return "No date";try{return new Date(typeof value === "number" ? value : String(value)).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}catch{return String(value)}}
function humanStatus(s: unknown){return String(s||"—").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase())}
function priorityClass(s: unknown){return s==="P0"?"bad":s==="P1"?"warn":" "}
export default function Home(){
 const [destination, setDestination] = useState(readDestination);
 const [demoOpen, setDemoOpen] = useState(false);
 const [demoVersion, setDemoVersion] = useState(0);
 const [demoError, setDemoError] = useState("");
 useEffect(() => {
   const restore = () => {
     setDestination(readDestination());
     if (portfolioMode) setDemoOpen(new URLSearchParams(window.location.search).has("demo"));
   };
   if (portfolioMode) restore();
   window.addEventListener("popstate", restore);
   return () => window.removeEventListener("popstate", restore);
 }, []);

 const go = useCallback((next: Destination, replace = false) => {
   const url = destinationUrl(next);
   if (url.href === window.location.href) return;
   if (replace) window.history.replaceState(window.history.state, "", url);
   else window.history.pushState(window.history.state, "", url);
   setDestination(next);
 }, []);
 const selectWorkspace = useCallback((id: string, replace?: boolean) => {
   go({workspaceId: id, page: "dashboard", projectId: "", tab: "Overview"}, replace);
 }, [go]);

 if (portfolioMode) {
   if (!demoOpen) return <ProjectLanding startHref="?demo=1" githubHref={portfolioRepository} />;
   const demoDestination = { ...destination, workspaceId: demoWorkspace.id };
   const reset = () => {
     if (!window.confirm("Reset the demo? This removes your changes and restores the sample projects.")) return;
     try {
       resetPortfolio();
       setDemoError("");
       go({ workspaceId: demoWorkspace.id, page: "dashboard", projectId: "", tab: "Overview" }, true);
       setDemoVersion((version) => version + 1);
     } catch (error) {
       setDemoError(error instanceof Error ? error.message : "Could not reset browser data.");
     }
   };
   return <ProjectDashboard key={demoVersion} workspace={demoWorkspace} destination={demoDestination} go={go}
     demo={{ reset, error: demoError }} />;
 }

 return <IdentityGate api={API} requestedWorkspace={destination.workspaceId} onWorkspaceChange={selectWorkspace} renderDashboard={(workspace, controls, members, start) => (
  <ProjectDashboard key={workspace?.id ?? "legacy"} workspace={workspace} controls={controls} members={members}
    destination={destination} go={go} start={start} />
 )} />;
}

function ProjectDashboard({workspace, controls, members, destination, go, start, demo}: {
 workspace?: Workspace; controls?: WorkspaceChrome; members?: ReactNode; destination: Destination;
 go: (next: Destination, replace?: boolean) => void;
 start?: WorkspaceStart;
 demo?: { reset: () => void; error: string };
}){
 const workspaceId = workspace?.id;
 const canEdit = workspace?.role !== "viewer";
 const request = useCallback((url: string, init?: RequestInit) => {
   if (portfolioMode) return portfolioRequest(url, init);
   if (!workspaceId) return fetch(url, init);
   const headers = new Headers(init?.headers);
   headers.set("X-Workspace-ID", workspaceId);
   return fetch(url, {...init, headers, credentials: "include", cache: "no-store"});
 }, [workspaceId]);
 const {page, projectId: selectedProjectId, tab: workspaceTab} = destination;
 const currentView = useRef(page);
 const currentProject = useRef(selectedProjectId);
 const activeLoad = useRef<AbortController | null>(null);
 const activeProjectLoad = useRef<AbortController | null>(null);
 const [overview,setOverview]=useState<WorkspaceSummary|null>(null);
 const [rows,setRows]=useState<AnyRow[]>([]);
 const [allTasks,setAllTasks]=useState<Task[]>([]);
 const [knowledgeRevision,setKnowledgeRevision]=useState(0);
 const [myTasks,setMyTasks]=useState<Task[]>([]);
 const [projects,setProjects]=useState<Project[]>([]);
 const [viewLoad, setViewLoad] = useState<{ page: View; status: "loading" | "ready" | "failed" }>();
 const loadStatus = viewLoad?.page === page ? viewLoad.status : "loading";
 const [error,setError]=useState("");
 const [query,setQuery]=useState("");
 const [searchResults,setSearchResults]=useState<WorkspaceSearch|null>(null);
 const activeSearch = useRef<AbortController | null>(null);
 const [modal,setModal]=useState<{module:string;row?:AnyRow;assignToMe?:boolean}|null>(
   start === "blank" && canEdit ? {module:"projects"} : null,
 );
 const [planOpen, setPlanOpen] = useState<false | "choose" | "ai" | "templates">(
   start === "ai" || start === "templates" ? start : false,
 );
 const [commandsOpen, setCommandsOpen] = useState(false);
 const [notice,setNotice]=useState("");
 const [chat,setChat]=useState("");
 const [chatInput,setChatInput]=useState("");
 const [chatProject,setChatProject]=useState("");
 const [chatAnswer,setChatAnswer]=useState<AnyRow|null>(null);
 const [notionStatus,setNotionStatus]=useState<AnyRow|null>(null);
 const [projectLoad, setProjectLoad] = useState<{ id: string; data: AnyRow | null; failed?: boolean }>();
 const workspaceData = projectLoad?.id === selectedProjectId ? projectLoad?.data : null;
 const [syncing,setSyncing]=useState(false);

 useEffect(() => {
   if (!workspaceId) return;
   function onShortcut(event: KeyboardEvent) {
     if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k" &&
         !document.querySelector("dialog[open]")) {
       event.preventDefault();
       setCommandsOpen(true);
     }
   }
   window.addEventListener("keydown", onShortcut);
   return () => window.removeEventListener("keydown", onShortcut);
 }, [workspaceId]);

 useLayoutEffect(() => {
   currentView.current = page;
   currentProject.current = selectedProjectId;
 }, [page, selectedProjectId]);

 const load = useCallback(async()=>{
   if (currentView.current !== page) return;
   activeLoad.current?.abort();
   const controller = new AbortController();
   activeLoad.current = controller;
   const init = {signal: controller.signal};
   const modulePath = page === "activity" ? "activity"
     : page === "calendar" || page === "timeline" ? "milestones" : configs[page]?.endpoint;
   setError("");
   try {
       const [summary, tasks, records, personal] = await Promise.all([
       request(`${API}/api/overview?as_of=${localCalendarDate()}`, init),
       request(`${API}/api/tasks`, init), modulePath && modulePath !== "tasks" && modulePath !== "projects"
         ? request(`${API}/api/${modulePath}`, init) : null,
       page === "my-tasks" && workspaceId ? request(`${API}/api/tasks?mine=true`, init) : null,
     ]);
     if (!summary.ok || !tasks.ok || (records && !records.ok) || (personal && !personal.ok)) {
       throw new Error("Could not load workspace data. Check the connection and your workspace access.");
     }
     const [nextOverview, nextTasks, nextRows, nextPersonal] = await Promise.all([
       summary.json(), tasks.json(), records?.json(), personal?.json(),
     ]);
     if (controller.signal.aborted || currentView.current !== page) return;
     setOverview(nextOverview);
     setProjects(nextOverview.projects ?? []);
     setAllTasks(nextTasks.items ?? []);
     setMyTasks(nextPersonal?.items ?? []);
     setRows(nextRows?.items ?? []);
     setViewLoad({page, status:"ready"});
   } catch (cause) {
     if (controller.signal.aborted || currentView.current !== page) return;
     setError(cause instanceof Error ? cause.message : "Could not load workspace data.");
     setViewLoad((previous) => previous?.page === page && previous.status === "ready" ? previous : {page, status:"failed"});
   }
 },[page, request, workspaceId]);
 useEffect(() => {
   // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the authorized request when the route changes.
   void load();
   return () => activeLoad.current?.abort();
 }, [load]);
 const loadProject = useCallback(async () => {
   if (!selectedProjectId || selectedProjectId !== currentProject.current) return;
   activeProjectLoad.current?.abort();
   const controller = new AbortController();
   activeProjectLoad.current = controller;
   try {
     const response = await request(`${API}/api/projects/${encodeURIComponent(selectedProjectId)}/workspace?as_of=${localCalendarDate()}`, {signal: controller.signal});
     if (controller.signal.aborted || currentProject.current !== selectedProjectId) return;
     if (response.status === 404 || response.status === 403) {
       setError("The project is unavailable in this workspace.");
       go({workspaceId: workspaceId ?? null, page: "projects", projectId: "", tab: "Overview"}, true);
       return;
     }
     if (!response.ok) throw new Error("Could not open the project.");
     const data = await response.json();
     if (!controller.signal.aborted && currentProject.current === selectedProjectId) {
       setProjectLoad({id: selectedProjectId, data});
     }
   } catch {
     if (!controller.signal.aborted && currentProject.current === selectedProjectId) {
       setProjectLoad({id: selectedProjectId, data: null, failed: true});
     }
   }
 }, [go, request, selectedProjectId, workspaceId]);
 useEffect(() => {
   // eslint-disable-next-line react-hooks/set-state-in-effect -- Refresh project data when the URL selects it.
   void loadProject();
   return () => activeProjectLoad.current?.abort();
 }, [loadProject]);
 useEffect(()=>{if(!workspaceId) request(`${API}/api/integrations/notion/status`).then(r=>r.json()).then(setNotionStatus).catch(()=>{})},[request,workspaceId]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(""),3500);return()=>clearTimeout(t)},[notice]);
 useEffect(() => () => activeSearch.current?.abort(), []);
 const closeSearch = useCallback(() => {
   activeSearch.current?.abort();
   setSearchResults(null);
 }, []);
 useEffect(() => {
   // eslint-disable-next-line react-hooks/set-state-in-effect -- A route change also cancels search, including browser Back.
   closeSearch();
 }, [page, selectedProjectId, workspaceTab, closeSearch]);
 useEffect(() => {
   const closeEditor = () => setModal(null);
   window.addEventListener("popstate", closeEditor);
   return () => window.removeEventListener("popstate", closeEditor);
 }, []);
 async function runSearch(event: FormEvent) {
   event.preventDefault();
   const submitted = query.trim();
   closeSearch();
   if (!submitted) return;
   const controller = new AbortController();
   activeSearch.current = controller;
   setSearchResults({query: submitted, status: "loading", items: []});
   try {
     const response = await request(`${API}/api/search?q=${encodeURIComponent(submitted)}`, {signal: controller.signal});
     if (!response.ok) throw new Error("Search failed.");
     const data = await response.json();
     if (!controller.signal.aborted) setSearchResults({query: submitted, status: "ready", items: data.items ?? []});
   } catch {
     if (!controller.signal.aborted) setSearchResults({query: submitted, status: "error", items: []});
   }
 }
 function openSearchItem(item: SearchItem) {
   if (item.entity_type === "projects") {
     openProject(item.id);
     document.getElementById("workspace-content")?.focus();
   } else {
     setModal({module: item.entity_type, row: item.entity_type === "tasks"
       ? allTasks.find((task) => task.id === item.id) ?? item : item});
   }
 }
 async function mutate(module:string,payload:AnyRow,id?:string){
   const endpoint=configs[module].endpoint;const method=id?"PATCH":"POST";
   const r=await request(`${API}/api/${endpoint}${id?`/${id}`:""}`,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   if(!r.ok){const body=await r.json().catch(()=>({}));const detail = Array.isArray(body.detail) ? body.detail.map((issue: {loc?: string[]; msg?: string}) => [issue.loc?.at(-1)?.replaceAll("_", " "), issue.msg].filter(Boolean).join(": ")).join(". ") : body.detail;
     throw new Error(typeof detail === "string" ? detail : "Could not save the record.");}
   const savedKnowledge = isKnowledgeKind(module) ? await r.json() : null;
   if (savedKnowledge && currentView.current === module) {
     setRows((current) => id ? current.map((row) => row.id === id ? savedKnowledge : row) : [savedKnowledge, ...current]);
   }
   if (savedKnowledge && selectedProjectId && (module === "research" || module === "decisions")) {
     setProjectLoad((current) => {
       if (!current?.data || current.id !== selectedProjectId) return current;
       const currentRows: AnyRow[] = current.data[module] ?? [];
       const updated = currentRows.filter((row) => row.id !== savedKnowledge.id);
       if (savedKnowledge.project_id === selectedProjectId) updated.unshift(savedKnowledge);
       return { ...current, data: { ...current.data, [module]: updated } };
     });
   }
   const createdProject = module === "projects" && !id ? await r.json() : null;
   setModal(null);
   if (searchResults) closeSearch();
   setNotice(`${configs[module].title} ${id ? "updated" : "created"}`);
   await load();
   if (createdProject && currentView.current === page) {
     openProject(createdProject.id, "Tasks");
   } else if (selectedProjectId) {
     await loadProject();
   }
 }
 async function remove(module:string,row:AnyRow){
   if(!confirm(`Delete "${row.name||row.title}"? This cannot be undone.`))return;
   const r=await request(`${API}/api/${configs[module].endpoint}/${row.id}`,{method:"DELETE"});
   if(!r.ok){const body=await r.json().catch(()=>({}));setError(body.detail||"Delete failed.");return;}if(module==="projects"&&selectedProjectId===row.id){navigate("projects", true)}setNotice("Record deleted");await load();
 }
 async function askAI(e:FormEvent){
   e.preventDefault();if(!chatInput.trim())return;setChat("Thinking from current local project records…");setChatAnswer(null);
   try{const r=await request(`${API}/api/ai/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:chatInput,project_id:chatProject})});const d=await r.json();setChatAnswer(d);setChat(d.answer||"No answer returned.");}
   catch{setChat("AI endpoint unavailable. Check the backend.");}
 }
 const projectName=(id:string)=>projects.find(p=>p.id===id)?.name||"Unassigned";
 function openProject(id: string, tab: ProjectTab = "Overview") {
   closeSearch();
   setError("");
   go({workspaceId: workspaceId ?? null, page: "projects", projectId: id, tab});
 }
 async function syncNotion(){if(workspaceId)return;setSyncing(true);setError("");try{const r=await request(`${API}/api/integrations/notion/sync-all`,{method:"POST"});const d=await r.json();if(!r.ok)throw new Error(d.detail||"Notion sync failed");const summary=(d.results||[]).map((x:AnyRow)=>x.error?`${x.entity_type}: ${x.error}`:x.skipped?`${x.entity_type}: skipped (not configured)`:`${x.entity_type}: +${x.pulled||0} pulled, +${x.pushed||0} created, +${x.pushed_updates||0} updates pushed${x.conflicts?.length?`, ${x.conflicts.length} conflict(s)`:""}`).join(" · ");setNotice(summary||"Notion sync finished");await load();const ns=await request(`${API}/api/integrations/notion/status`);setNotionStatus(await ns.json());}catch(error){setError(error instanceof Error ? error.message : "Notion sync failed")}finally{setSyncing(false)}}
 const recordTitle=(r:AnyRow)=>r.name||r.title||r.summary||r.action||"Untitled";
 function navigate(view: View, replace = false) {
   closeSearch();
   setError("");
   go({workspaceId: workspaceId ?? null, page: view, projectId: "", tab: "Overview"}, replace);
 }
 function openCreate(){if(configs[page])setModal({module:page==="tasks"&&!projects.length?"projects":page})}
 function renderDashboard() {
   if (!overview) return null;
   return <WorkspaceDashboard summary={overview} tasks={allTasks} email={controls?.email}
     onProject={openProject} onProjectMilestones={(id) => openProject(id, "Milestones")}
     onTask={(task) => setModal({module:"tasks",row:task})}
     onProjects={() => navigate("projects")} onMilestones={() => navigate("milestones")}
     onActivity={() => navigate("activity")} onBriefing={workspaceId ? (id) => openProject(id, "Briefing") : undefined}
     onCreate={canEdit ? () => navigate("create") : undefined}
     onPlan={canEdit && workspaceId ? () => setPlanOpen("ai") : undefined}
     onIdea={canEdit ? () => setModal({module:"ideas"}) : undefined}
     onNewTask={canEdit && projects.length ? () => setModal({module:"tasks"}) : undefined} />;
 }
 function renderModule(){
   if (demo && (page === "settings" || page === "account" || page === "ai-settings" || page === "ai")) {
     return <section className="ws-card stack"><h2>Portfolio demo</h2>
       <p>Project changes are saved in this browser. Copilot uses a simulator that reads the sample workspace.</p>
       <div className="pillrow">
       {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Full navigation exits the query-based demo. */}
       <a className="btn" href="/">Back to landing page</a></div>
     </section>;
   }
   if(page==="dashboard")return renderDashboard();
   if(page==="create")return canEdit ? <ProjectCreation canPlan={Boolean(workspaceId)} onOpen={(mode) => {
     if (mode === "blank") setModal({module:"projects"});
     else setPlanOpen(mode);
   }} /> : <section className="ws-card ws-empty"><h1>Project creation is unavailable</h1><p>Your workspace role allows viewing projects.</p>
     <button className="btn" onClick={() => navigate("projects")}>View projects</button></section>;
   if(page==="copilot")return <Copilot api={API} projects={projects} request={request} canEdit={canEdit}
     onBriefing={() => navigate("briefing")} />;
   if(page==="briefing")return <WorkspaceBriefing api={API} projects={projects} request={request} />;
   if(page==="calendar" || page==="timeline")return <WorkspaceSchedule mode={page} projects={projects} tasks={allTasks}
     milestones={rows as Parameters<typeof WorkspaceSchedule>[0]["milestones"]} onNavigate={navigate}
     onOpen={(entry) => {
       if (entry.kind === "target") openProject(entry.id);
       else setModal({module:entry.kind === "task" ? "tasks" : "milestones",row:entry.record});
     }} />;
   if (page === "projects" && selectedProjectId) {
     if (!workspaceData) {
       return projectLoad?.id === selectedProjectId && projectLoad.failed
         ? <div role="alert">Could not open the project. <button className="btn" onClick={() => { setProjectLoad(undefined); void loadProject(); }}>Retry</button></div>
         : <div className="loading" role="status">Opening project…</div>;
     }
     return <ProjectWorkspace canEdit={canEdit} showBriefing={Boolean(workspaceId)} request={request}
       data={workspaceData} tab={workspaceTab} setTab={(tab) => go({...destination, tab})}
       onBack={() => navigate("projects")} onDelete={() => remove("projects",workspaceData.project)}
       onEdit={() => setModal({module:"projects",row:workspaceData.project})}
       onCreateTask={() => setModal({module:"tasks",row:{project_id:selectedProjectId,status:"Todo"}})}
       onStartTask={async (task) => { await mutate("tasks",{status:"In Progress"},task.id); setNotice("Task moved to In Progress"); }}
       onCompleteTask={(task) => mutate("tasks", {status:"Done"}, task.id)}
       onEditTask={(row) => setModal({module:"tasks",row})} onEditResearch={(row) => setModal({module:"research",row})}
       onEditDecision={(row) => setModal({module:"decisions",row})} onEditMilestone={(row) => setModal({module:"milestones",row})} />;
   }
   if(page==="ai")return <div className="grid3">
    <div className="panel"><div className="eyebrow">PROJECT COPILOT</div><h2>Ask your workspace</h2><p className="muted small">Suggestions use local planning rules and the project context you choose.</p><form onSubmit={askAI} className="stack"><label className="field">Project context<select value={chatProject} onChange={e=>setChatProject(e.target.value)}><option value="">Entire portfolio</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field">What do you want to know?<textarea value={chatInput} onChange={e=>setChatInput(e.target.value)} placeholder="What should I work on next? Which projects are blocked? Summarize this project…" /></label><button className="btn primary" type="submit">Ask Project HQ ↗</button></form></div>
    <div className="panel" style={{gridColumn:"span 2"}}><div className="sectionhead"><h2>Response</h2><span className="tag">Local starter</span></div>{chat?<div className="chatbubble">{chat}</div>:<div className="empty">Your answer and source information will appear here.</div>}{chatAnswer&&<p className="muted small" style={{marginTop:12}}>Sources: {chatAnswer.sources?.join(", ")}<br/>{chatAnswer.disclaimer}</p>}</div>
   </div>;
   if(page==="settings")return <div className="settings-stack">
    <section className="ws-card ws-settings-profile"><div className="ws-project-mark"><WorkspaceIcon name="projects" /></div>
      <div><h2>{workspace?.name || "Local workspace"}</h2>{workspace && <p className="muted">{humanStatus(workspace.role)} access{workspace.is_demo && " · Private demo"}</p>}</div></section>
    {members}
    <section className="ws-card"><h2>Local tools</h2><p className="muted">Use planning rules from recorded project data.</p>
      <button className="btn" onClick={() => navigate("ai")}>Open local assistant</button></section>
    {!workspaceId && <section className="panel"><h2>Notion sync</h2>{notionStatus?.configured ? <button className="btn primary" disabled={syncing} onClick={syncNotion}>{syncing ? "Syncing…" : "Sync configured databases"}</button> : <p className="muted">Set the Notion token and database IDs in the local backend configuration to enable sync.</p>}</section>}
   </div>;
   if(page==="account")return controls ? <section className="ws-card ws-settings-profile">
     <span className="ws-project-mark"><WorkspaceIcon name="user" /></span><div><h2>{controls.email}</h2>
     <p className="muted">Share your account ID with a workspace owner to join.</p><code>{controls.accountId}</code></div>
   </section> : <section className="ws-card ws-empty"><h2>Local mode</h2><p>Account settings are available when sign-in is configured.</p></section>;
   if(page==="ai-settings")return workspace?.role === "owner" ? <AISettings api={API} workspaceId={workspace.id} request={request} />
     : <section className="ws-card ws-empty"><h2>AI settings are managed by the workspace owner</h2></section>;
   if(page==="activity")return <WorkspaceActivity rows={rows as Parameters<typeof WorkspaceActivity>[0]["rows"]} />;
   if (page === "my-tasks") {
    if (!workspaceId) return <div className="empty"><h2>Sign in to use My Tasks</h2></div>;
    if (!projects.length) return <div className="empty"><h2>No projects yet</h2><p>Tasks belong to projects.</p>
      {canEdit && <button className="btn primary" onClick={() => setModal({module:"projects"})}>Create a project</button>}</div>;
    return <MyTasks tasks={myTasks} projects={projects}
      onAdd={canEdit ? () => setModal({module:"tasks", assignToMe:true,
        row:projects.length === 1 ? {project_id:projects[0].id} : undefined}) : undefined}
      onOpen={(task) => setModal({module:"tasks",row:task})}
      onDone={canEdit ? (task) => mutate("tasks",{status:"Done"},task.id) : undefined} />;
   }
   if (page === "library") return <WorkspaceLibrary api={API} request={request} projects={projects} revision={knowledgeRevision}
     onOpen={(module,row) => setModal({module,row})}
     onCreate={canEdit ? (module) => setModal({module}) : undefined} />;
   if (isKnowledgeKind(page)) {
    return <KnowledgeLibrary key={page} api={API} kind={page} request={request} rows={rows as Parameters<typeof KnowledgeLibrary>[0]["rows"]}
      projects={projects} hasWorkspace={Boolean(workspaceId) && !demo} canEdit={canEdit} isOwner={workspace?.role === "owner"}
      revision={knowledgeRevision} onOpen={(row) => setModal({module:page,row})}
      onCreate={openCreate} onDelete={(row) => remove(page,row)} />;
   }
   if (page === "tasks") {
    if (!projects.length) return <div className="empty"><h2>No projects yet</h2><p>Tasks belong to projects.</p>{canEdit && <button className="btn primary" onClick={() => setModal({module:"projects"})}>Create a project</button>}</div>;
    return <TaskBoard tasks={allTasks} projectName={projectName}
      onAdd={canEdit ? (status) => setModal({module:"tasks",row:{status}}) : undefined}
      onEdit={(task) => setModal({module:"tasks",row:task})}
      onMove={(task,status) => mutate("tasks",{status},task.id)}
      onDelete={(task) => remove("tasks",task)} />;
   }
   if (page === "projects") return <ProjectList projects={projects} onOpen={openProject} onCreate={canEdit ? () => navigate("create") : undefined} />;
   const recordConfig = configs[page];
   if (!recordConfig) return null;
   if (!rows.length) return <section className="empty"><h2>No {recordConfig.endpoint} yet</h2>{canEdit && <button className="btn primary" onClick={openCreate}>Create {recordConfig.title.toLowerCase()}</button>}</section>;
   return <div className="tablewrap"><table className="table"><thead><tr><th>Name</th><th>Project</th><th>Status / Type</th><th>Priority / Date</th><th>Actions</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><div style={{fontWeight:700}}>{recordTitle(r)}</div><div className="muted" style={{marginTop:4,maxWidth:360}}>{(r.description||r.summary||r.rationale||r.context||"").slice(0,110)}</div></td><td>{projectName(r.project_id)}</td><td><span className="tag">{humanStatus(r.status||r.kind||"Saved")}</span></td><td>{r.priority?<span className={`tag ${priorityClass(r.priority)}`}>{r.priority}</span>:safeDate(r.due_date||r.created_at)}</td><td><button className="btn" onClick={()=>setModal({module:page,row:r})}>{canEdit ? "Edit" : "View"}</button>{canEdit && <button className="btn ghost" onClick={()=>remove(page,r)}>Delete</button>}</td></tr>)}</tbody></table></div>;
 }
 const knowledge = knowledgeViews.some((item) => item.view === page);
 const settingsViews = [{view:"settings",label:"Workspace"}, {view:"account",label:"Account"}, {view:"ai-settings",label:"AI settings"}] as const;
 const createLabel = page === "tasks" && !projects.length ? null : configs[page]?.title;
 const shortcuts: Command[] = (["dashboard", "projects", "my-tasks", "tasks", "calendar", "timeline", "library", "ideas", "research", "decisions", "milestones", "copilot", "briefing", "activity", "settings", "account", "ai-settings"] as const)
   .filter((view) => demo ? view !== "ai-settings" && view !== "account" : view !== "ai-settings" || workspace?.role === "owner")
   .map((view) => ({ id: view, label: `Go to ${titles[view]}`, run: () => navigate(view) }));
 if (canEdit) {
   shortcuts.push({ id: "plan", label: "Plan a project", run: () => setPlanOpen("choose") });
   for (const [module, label] of [["projects", "New project"], ["tasks", "New task"], ["milestones", "New milestone"],
                                ["ideas", "New idea"], ["research", "New research"], ["decisions", "New decision"]]) {
     if (module === "tasks" && !projects.length) continue;
     shortcuts.push({ id: `new-${module}`, label, run: () => setModal({
       module, row: selectedProjectId && module !== "projects" ? { project_id: selectedProjectId } : undefined,
     }) });
   }
 }
 const selectedName = workspaceData?.project.name ?? projects.find(project => project.id === selectedProjectId)?.name;
 const crumbs = selectedProjectId && selectedName
   ? [{label: "Projects", onClick: () => navigate("projects")}, {label: selectedName, onClick: () => openProject(selectedProjectId)}, {label: workspaceTab}]
   : [{label: "Workspace", onClick: page === "dashboard" ? undefined : () => navigate("dashboard")}, {label: titles[page]}];
 return <AppShell view={page} onNavigate={navigate} switcher={controls?.switcher} account={controls?.account}
    workspaceName={workspace?.name || "Personal workspace"} crumbs={crumbs} query={query} onQuery={setQuery} onSearch={runSearch} showCopilot={Boolean(workspaceId)}
    onCreate={canEdit ? () => navigate("create") : undefined} onCommands={workspaceId ? () => setCommandsOpen(true) : undefined}>
    {controls?.error && <div className="notice hq-feedback hq-error" role="alert">{controls.error}</div>}
    {demo && <div className="notice ws-demo-notice"><span>Portfolio demo · Saved in this browser · Simulated AI</span>
      <button className="btn" onClick={demo.reset}>Reset demo</button></div>}
    {demo?.error && <p className="notice hq-error" role="alert">{demo.error}</p>}
    {workspace?.is_demo && <p className="notice">Demo workspace · Private sample project and records</p>}
    {notice && <div className="notice hq-feedback" role="status">{notice}</div>}
    {error && <div className="notice hq-feedback hq-error" role="alert">{error}</div>}
    {searchResults ? <SearchResults result={searchResults} onClose={closeSearch} onOpen={openSearchItem} projectName={projectName} /> : <>
      {page !== "dashboard" && page !== "create" && !(page === "projects" && selectedProjectId) && <div className="pagehead">
       <div><h1>{titles[page]}</h1>{descriptions[page] && <p className="subtitle">{demo && page === "copilot"
         ? "Try simulated chat and proposals with the records in this demo workspace." : descriptions[page]}</p>}</div>
       {loadStatus === "ready" && canEdit && createLabel && !(page === "projects" && selectedProjectId) && <div className="portfolio-actions">
         {workspaceId && page === "projects" && <button className="btn" onClick={() => setPlanOpen("choose")}>Plan a project</button>}
         <button className="btn primary" onClick={page === "projects" ? () => navigate("create") : openCreate}>New {createLabel.toLowerCase()}</button>
       </div>}
      </div>}
      {knowledge && <nav className="hq-subnav" aria-label="Knowledge views">{knowledgeViews.map(({view,label}) => <button className="workspace-tab" aria-current={page === view ? "page" : undefined} key={view} onClick={() => navigate(view)}>{label}</button>)}</nav>}
      {!demo && settingsViews.some((item) => item.view === page) && <nav className="hq-subnav" aria-label="Settings views">
        {settingsViews.filter((item) => item.view !== "ai-settings" || workspace?.role === "owner" || page === "ai-settings")
          .map(({view,label}) => <button className="workspace-tab" key={view} aria-current={page === view ? "page" : undefined} onClick={() => navigate(view)}>{label}</button>)}
      </nav>}
      {(page === "projects" && !selectedProjectId || page === "milestones") && <nav className="hq-subnav" aria-label="Project views"><button className="workspace-tab" aria-current={page === "projects" ? "page" : undefined} onClick={() => navigate("projects")}>All projects</button><button className="workspace-tab" aria-current={page === "milestones" ? "page" : undefined} onClick={() => navigate("milestones")}>Milestones</button></nav>}
      {loadStatus === "loading" ? <div className="loading" role="status">Loading your workspace…</div>
        : loadStatus === "failed" ? <button className="btn" onClick={() => {setViewLoad({page,status:"loading"});void load();}}>Retry loading</button>
        : renderModule()}
    </>}
  {modal&&<RecordModal key={`${modal.module}:${modal.row?.id ?? "new"}`} readOnly={!canEdit} module={modal.module}
    row={modal.row} projects={projects} tasks={allTasks}
    assignToMe={modal.assignToMe} onClose={()=>setModal(null)}
    onSave={async(data)=>{await mutate(modal.module,modal.assignToMe ? {...data,assign_to_me:true} : data,modal.row?.id);
      if (isKnowledgeKind(modal.module)) setKnowledgeRevision((revision) => revision + 1);}}
    renderDetails={workspaceId && modal.row?.id && isLinkKind(modal.module) ? (locked, navigateRecord) => <>
      {modal.module === "tasks" && <TaskBreakdown taskId={modal.row?.id} projectId={modal.row?.project_id}
        api={API} request={request} readOnly={!canEdit} locked={locked}
        onChange={async () => { await load(); if (selectedProjectId) await loadProject(); }} />}
      {!demo && <KnowledgeDetails api={API} request={request} kind={modal.module as LinkKind} id={modal.row?.id} locked={locked}
        readOnly={!canEdit} onBookmark={() => setKnowledgeRevision((value) => value + 1)}
        onOpen={(module,row) => navigateRecord(() => setModal({module,row}))} />}
    </> : undefined} />}
  {commandsOpen && <CommandPalette api={API} request={request} shortcuts={shortcuts} onRecord={openSearchItem}
    onClose={() => setCommandsOpen(false)} />}
  {planOpen && canEdit && <ProjectPlan api={API} request={request} initialFocus={planOpen} onClose={() => setPlanOpen(false)}
    onCreated={(id) => { setPlanOpen(false); setNotice("Project created from your reviewed plan."); openProject(id); void load(); }} />}
 </AppShell>;
}

function ProjectWorkspace({canEdit, showBriefing, request, data, tab, setTab, onBack, onEdit, onDelete,
 onCreateTask, onStartTask, onCompleteTask, onEditTask, onEditResearch, onEditDecision, onEditMilestone}: {
 canEdit:boolean; showBriefing:boolean; request:(url:string, init?:RequestInit)=>Promise<Response>; data:AnyRow;
 tab:ProjectTab; setTab:(tab:ProjectTab)=>void; onBack:()=>void; onEdit:()=>void; onDelete:()=>void;
 onCreateTask:()=>void; onStartTask:(row:AnyRow)=>Promise<void>; onCompleteTask:(row:AnyRow)=>Promise<void>; onEditTask:(row:AnyRow)=>void;
 onEditResearch:(row:AnyRow)=>void; onEditDecision:(row:AnyRow)=>void; onEditMilestone:(row:AnyRow)=>void;
}){
 const p = data.project;
 const tasks = data.tasks || [];
 function openScheduleEntry(entry: ScheduleEntry) {
   if (entry.kind === "target") { setTab("Overview"); return; }
   const rows: AnyRow[] = entry.kind === "task" ? tasks : data.milestones;
   const record = rows.find((row) => row.id === entry.id);
   if (record) (entry.kind === "task" ? onEditTask : onEditMilestone)(record);
 }
 return <div className="workspace-page">
   <button className="textbtn backbtn" onClick={onBack}>← All projects</button>
   <div className="ws-project-heading">
     <ProjectMark id={p.id} />
     <div className="ws-project-heading-copy">
       <p className="ws-kicker">{p.area || "Project workspace"}</p>
       <h1>{p.name}</h1><p>{p.description || "No project description yet."}</p>
       <div className="pillrow">
         <span className={`tag ${p.status === "blocked" ? "bad" : p.status === "active" ? "good" : ""}`}>{humanStatus(p.status)}</span>
         <span className="tag">{p.priority}</span>
         <HealthBadge label={data.metrics.health.label} />
         {p.target_date && <span className="tag">Target · {calendarDateLabel(p.target_date)}</span>}
       </div>
     </div>
     <div className="pillrow">
       {showBriefing && <button className="btn" onClick={() => setTab("Copilot")}><WorkspaceIcon name="ai" />Open Copilot</button>}
       {canEdit && <><button className="btn" onClick={onEdit}>Edit project</button><button className="btn" onClick={onDelete}>Delete project</button></>}
     </div>
   </div>
   <nav className="workspace-tabs" aria-label="Project tabs">
     {projectTabs.filter((item) => showBriefing || (item !== "Briefing" && item !== "Copilot")).map((item) =>
       <button key={item} className={`workspace-tab ${tab === item ? "selected" : ""}`} aria-current={tab === item ? "page" : undefined}
         onClick={() => setTab(item)}>{item}{item === "Tasks" && <span aria-hidden="true">{tasks.length}</span>}</button>)}
   </nav>
   {tab === "Overview" && <div className="stack">
     <div className="ws-project-overview-grid">
       <WorkspacePanel title="Project progress">
         <ProjectProgress project={p} /><p className="muted">{data.metrics.completion.done} of {data.metrics.completion.total} top-level tasks complete</p>
       </WorkspacePanel>
       {showBriefing && <WorkspacePanel title="Copilot daily briefing">
         <p className="muted">Use current project records to request a briefing.</p>
         <button className="btn" onClick={() => setTab("Briefing")}>Open briefing <WorkspaceIcon name="arrow" /></button>
       </WorkspacePanel>}
     </div>
     <ProjectOverview project={p} metrics={data.metrics} recent={data.recent_activity} entries={data.schedule}
       onTasks={() => setTab("Tasks")} onMilestones={() => setTab("Milestones")} onSchedule={() => setTab("Schedule")} onEdit={canEdit ? onEdit : undefined} />
   </div>}
   {(tab === "Schedule" || tab === "Timeline") && <ProjectSchedule key={p.id + tab} entries={data.schedule} today={data.metrics.as_of}
     initialMode={tab === "Timeline" ? "timeline" : "calendar"} onOpen={openScheduleEntry} />}
   {tab === "Activity" && <WorkspacePanel title="Project activity">
     {data.recent_activity.length ? <ul className="ws-dashboard-list">{(data.recent_activity as {id:string;summary:string;created_at:string}[]).map(event =>
       <li key={event.id} className="ws-activity-row"><span>{event.summary}</span><time dateTime={event.created_at}>{calendarDateLabel(event.created_at.slice(0,10))}</time></li>)}</ul>
       : <p className="muted">No project activity recorded yet.</p>}
   </WorkspacePanel>}
   {tab === "Copilot" && showBriefing && <Copilot key={p.id} api={API} request={request} projects={[p]} canEdit={canEdit} />}
   {tab === "Report" && <ProjectReport key={p.id} project={p} metrics={data.metrics} entries={data.schedule} />}
   {tab === "Briefing" && (showBriefing ? <ProjectBriefing key={p.id} project={p} api={API} request={request} asOf={data.metrics.as_of} />
     : <p className="muted">Sign in and select a workspace to use project briefings.</p>)} {tab==='Tasks'&&<ProjectTasks tasks={tasks} canEdit={canEdit} onAdd={onCreateTask} onEdit={onEditTask} onStart={onStartTask} onComplete={onCompleteTask} />}
 {tab==='Research'&&<div className="panel"><div className="sectionhead"><h3>Research library</h3><span className="tag">{(data.research||[]).length} sources</span></div>{(data.research||[]).map((r:AnyRow)=><div className="listline" key={r.id}><div><strong>{r.title}</strong><p className="muted small">{r.summary}</p>{r.url&&<a className="textlink" href={r.url} target="_blank" rel="noreferrer">Open source ↗</a>}</div><button className="btn" onClick={()=>onEditResearch(r)}>{canEdit ? "Edit" : "View"}</button></div>)}{!(data.research||[]).length&&<div className="empty">Research items for this project will appear here.</div>}</div>}
 {tab==='Decisions'&&<div className="panel"><div className="sectionhead"><h3>Decision log</h3><span className="tag">{(data.decisions||[]).length} decisions</span></div>{(data.decisions||[]).map((d:AnyRow)=><div className="decision-card" key={d.id}><strong>{d.title}</strong><p className="muted small">{d.context}</p><div className="decision-choice"><span className="tiny muted">CHOSEN OPTION</span><div>{d.chosen_option||'Not recorded'}</div></div><p className="small">{d.rationale}</p><button className="btn" onClick={()=>onEditDecision(d)}>{canEdit ? "Edit decision" : "View decision"}</button></div>)}{!(data.decisions||[]).length&&<div className="empty">Document important choices so future contributors understand why.</div>}</div>}
 {tab==='Milestones'&&<div className="panel"><div className="sectionhead"><h3>Milestone progress</h3><span className="tag">{data.metrics.milestones.done} / {data.metrics.milestones.total} complete</span></div>{(data.milestones||[]).map((m:AnyRow)=><div className="listline" key={m.id}><div><strong>{m.title}</strong><div className="muted small">{m.description}</div></div><div className="pillrow"><span className="tag">{m.status}</span><span className="tag">{calendarDateLabel(m.due_date)}</span><button className="btn" onClick={()=>onEditMilestone(m)}>{canEdit ? "Edit" : "View"}</button></div></div>)}{!(data.milestones||[]).length&&<div className="empty">Create milestones to define meaningful checkpoints.</div>}</div>}
 </div>
}
