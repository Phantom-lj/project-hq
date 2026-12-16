"use client";

import { type FormEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppShell, knowledgeViews, type View } from "./app-shell";
import { Copilot, ProjectBriefing } from "./copilot";
import { CommandPalette, type Command } from "./command-palette";
import { AISettings } from "./ai-settings";
import { ProjectTasks } from "./project-tasks";
import { ProjectCard, ProjectList, type Project } from "./project-list";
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
import type { Workspace } from "./workspaces";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
type AnyRow = Record<string, any>;
const titles: Record<View, string> = {
 dashboard:"Overview", projects:"Projects", tasks:"Tasks", "my-tasks":"My Tasks", ideas:"Knowledge", research:"Knowledge",
 decisions:"Knowledge", milestones:"Milestones", ai:"Local assistant", copilot:"Copilot", activity:"Activity", settings:"Settings",
};
const descriptions: Partial<Record<View,string>> = {
 dashboard:"See what is underway and what needs your attention.", projects:"Track progress and open project details.",
 tasks:"Plan work and move tasks through the board.", "my-tasks":"See your assignments across projects in this workspace.", ideas:"Capture ideas, collect research, and record decisions.",
 research:"Capture ideas, collect research, and record decisions.", decisions:"Capture ideas, collect research, and record decisions.",
 milestones:"Keep track of important dates across projects.", ai:"Get suggestions from the workspace’s existing planning rules.",
 copilot:"Chat about a project with local Ollama or a configured external provider. Review and approve any suggested record changes before saving.",
};
function safeDate(value:any){if(!value)return "No date";try{return new Date(value).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}catch{return value}}
function humanStatus(s:any){return String(s||"—").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase())}
function priorityClass(s:any){return s==="P0"?"bad":s==="P1"?"warn":" "}
export default function Home(){
 const [destination, setDestination] = useState(readDestination);
 useEffect(() => {
   const restore = () => setDestination(readDestination());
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

 return <IdentityGate api={API} requestedWorkspace={destination.workspaceId} onWorkspaceChange={selectWorkspace} renderDashboard={(workspace, controls, members) => (
  <ProjectDashboard key={workspace?.id ?? "legacy"} workspace={workspace} controls={controls} members={members}
    destination={destination} go={go} />
 )} />;
}

function ProjectDashboard({workspace, controls, members, destination, go}: {
 workspace?: Workspace; controls?: ReactNode; members?: ReactNode; destination: Destination;
 go: (next: Destination, replace?: boolean) => void;
}){
 const workspaceId = workspace?.id;
 const canEdit = workspace?.role !== "viewer";
 const request = useCallback((url: string, init?: RequestInit) => {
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
 const [overview,setOverview]=useState<AnyRow|null>(null);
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
 const [modal,setModal]=useState<{module:string;row?:AnyRow;assignToMe?:boolean}|null>(null);
 const [planOpen, setPlanOpen] = useState(false);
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
     : ["ideas", "research", "decisions", "milestones"].includes(page) ? configs[page].endpoint : null;
   setError("");
   try {
     const [summary, portfolio, tasks, records, personal] = await Promise.all([
       request(`${API}/api/overview`, init), request(`${API}/api/projects`, init),
       request(`${API}/api/tasks`, init), modulePath ? request(`${API}/api/${modulePath}`, init) : null,
       page === "my-tasks" && workspaceId ? request(`${API}/api/tasks?mine=true`, init) : null,
     ]);
     if (!summary.ok || !portfolio.ok || !tasks.ok || (records && !records.ok) || (personal && !personal.ok)) {
       throw new Error("Could not load workspace data. Check the connection and your workspace access.");
     }
     const [nextOverview, nextProjects, nextTasks, nextRows, nextPersonal] = await Promise.all([
       summary.json(), portfolio.json(), tasks.json(), records?.json(), personal?.json(),
     ]);
     if (controller.signal.aborted || currentView.current !== page) return;
     setOverview(nextOverview);
     setProjects(nextProjects.items ?? []);
     setAllTasks(nextTasks.items ?? []);
     setMyTasks(nextPersonal?.items ?? []);
     setRows(nextRows?.items ?? []);
     setViewLoad({page, status:"ready"});
   } catch (cause) {
     if (controller.signal.aborted || currentView.current !== page) return;
     setError(cause instanceof Error ? cause.message : "Could not load workspace data.");
     setViewLoad((previous) => previous?.page === page && previous.status === "ready" ? previous : {page, status:"failed"});
   }
 },[page, request]);
 useEffect(() => {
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
 async function syncNotion(){if(workspaceId)return;setSyncing(true);setError("");try{const r=await request(`${API}/api/integrations/notion/sync-all`,{method:"POST"});const d=await r.json();if(!r.ok)throw new Error(d.detail||"Notion sync failed");const summary=(d.results||[]).map((x:AnyRow)=>x.error?`${x.entity_type}: ${x.error}`:x.skipped?`${x.entity_type}: skipped (not configured)`:`${x.entity_type}: +${x.pulled||0} pulled, +${x.pushed||0} created, +${x.pushed_updates||0} updates pushed${x.conflicts?.length?`, ${x.conflicts.length} conflict(s)`:""}`).join(" · ");setNotice(summary||"Notion sync finished");await load();const ns=await request(`${API}/api/integrations/notion/status`);setNotionStatus(await ns.json());}catch(e:any){setError(e.message||"Notion sync failed")}finally{setSyncing(false)}}
 const recordTitle=(r:AnyRow)=>r.name||r.title||r.summary||r.action||"Untitled";
 function navigate(view: View, replace = false) {
   closeSearch();
   setError("");
   go({workspaceId: workspaceId ?? null, page: view, projectId: "", tab: "Overview"}, replace);
 }
 function openCreate(){if(configs[page])setModal({module:page==="tasks"&&!projects.length?"projects":page})}
 function renderDashboard(){
   if(!overview)return null;
   const hasProjects = overview.projects_total > 0;
   return <>
    {!hasProjects && <section className="empty first-project">
     <h2>{canEdit ? "Create your first project" : "No projects yet"}</h2>
     <p>{canEdit ? "Start with a goal, then add tasks as you work." : "Projects will appear here when your team adds them."}</p>
     {canEdit && <button className="btn primary" onClick={() => setModal({module:"projects"})}>Create project</button>}
    </section>}
    <div className="grid">
     <Metric label="ACTIVE PROJECTS" value={overview.projects_active} note={`${overview.projects_total} projects in portfolio`}/>
     <Metric label="OPEN TASKS" value={overview.tasks_open} note={`${overview.tasks_done} completed`}/>
     <Metric label="IDEAS IN INBOX" value={overview.ideas_inbox} note="Ready for triage"/>
     <Metric label="RESEARCH ITEMS" value={overview.research_total} note="Saved knowledge"/>
    </div>
    {hasProjects && <div className="section">
     <div className="sectionhead"><h2>Projects</h2><button className="btn" onClick={()=>navigate("projects")}>View all projects</button></div>
     <div className="projectgrid">{(overview.projects || []).map((p: Project) => <ProjectCard key={p.id} project={p} onOpen={() => openProject(p.id)} />)}</div>
    </div>}
    <div className="grid3 section">
     <div className="panel"><div className="sectionhead"><h2>Recent activity</h2><button className="textbtn" onClick={() => navigate("activity")}>View activity</button></div>
      {(overview.recent_activity||[]).slice(0,4).map((a:AnyRow)=><div className="rowbetween small" style={{padding:"9px 0",borderBottom:"1px solid var(--line)"}} key={a.id}><span>{a.summary}</span><span className="muted">{safeDate(a.created_at)}</span></div>)}
      {!overview.recent_activity?.length&&<p className="muted small">Activity appears here as you work.</p>}
     </div>
     {canEdit && <div className="panel"><div className="sectionhead"><h2>Quick capture</h2></div><div className="pillrow"><button className="btn" onClick={() => {navigate("ideas");setModal({module:"ideas"});}}>Capture idea</button>{projects.length > 0 && <button className="btn" onClick={() => {navigate("tasks");setModal({module:"tasks"});}}>Add task</button>}</div></div>}
    </div>
   </>;
 }
 function renderModule(){
   if(page==="dashboard")return renderDashboard();
   if(page==="copilot")return <Copilot api={API} projects={projects} request={request} canEdit={canEdit} />;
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
       onEditTask={(row) => setModal({module:"tasks",row})} onEditResearch={(row) => setModal({module:"research",row})}
       onEditDecision={(row) => setModal({module:"decisions",row})} onEditMilestone={(row) => setModal({module:"milestones",row})} />;
   }
   if(page==="ai")return <div className="grid3">
    <div className="panel"><div className="eyebrow">PROJECT COPILOT</div><h2>Ask your workspace</h2><p className="muted small">Suggestions use local planning rules and the project context you choose.</p><form onSubmit={askAI} className="stack"><label className="field">Project context<select value={chatProject} onChange={e=>setChatProject(e.target.value)}><option value="">Entire portfolio</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field">What do you want to know?<textarea value={chatInput} onChange={e=>setChatInput(e.target.value)} placeholder="What should I work on next? Which projects are blocked? Summarize this project…" /></label><button className="btn primary" type="submit">Ask Project HQ ↗</button></form></div>
    <div className="panel" style={{gridColumn:"span 2"}}><div className="sectionhead"><h2>Response</h2><span className="tag">Local starter</span></div>{chat?<div className="chatbubble">{chat}</div>:<div className="empty">Your answer and source information will appear here.</div>}{chatAnswer&&<p className="muted small" style={{marginTop:12}}>Sources: {chatAnswer.sources?.join(", ")}<br/>{chatAnswer.disclaimer}</p>}</div>
   </div>;
   if(page==="settings")return <div className="settings-stack">
    <section className="panel"><h2>{workspace?.name || "Local workspace"}</h2>{workspace && <p className="muted">Your role is <strong>{humanStatus(workspace.role)}</strong>.</p>}<button className="btn" onClick={() => navigate("ai")}>Open local assistant</button></section>
    {members}
    {workspace?.role === "owner" && <AISettings api={API} workspaceId={workspace.id} request={request} />}
    {!workspaceId && <section className="panel"><h2>Notion sync</h2>{notionStatus?.configured ? <button className="btn primary" disabled={syncing} onClick={syncNotion}>{syncing ? "Syncing…" : "Sync configured databases"}</button> : <p className="muted">Set the Notion token and database IDs in the local backend configuration to enable sync.</p>}</section>}
   </div>;
   if(page==="activity")return <div className="panel">{rows.length?<div className="stack">{rows.map(r=><div key={r.id} className="rowbetween" style={{padding:"10px 0",borderBottom:"1px solid var(--line)"}}><div><div>{r.summary}</div><div className="muted small">{r.entity_type} · {r.action}</div></div><span className="muted small">{safeDate(r.created_at)}</span></div>)}</div>:<div className="empty">No activity yet.</div>}</div>;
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
   if (isKnowledgeKind(page)) {
    return <KnowledgeLibrary key={page} api={API} kind={page} request={request} rows={rows as Parameters<typeof KnowledgeLibrary>[0]["rows"]}
      projects={projects} hasWorkspace={Boolean(workspaceId)} canEdit={canEdit} isOwner={workspace?.role === "owner"}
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
   if (page === "projects") return <ProjectList projects={projects} onOpen={openProject} onCreate={canEdit ? openCreate : undefined} />;
   const module = configs[page];
   if (!module) return null;
   if (!rows.length) return <section className="empty"><h2>No {module.endpoint} yet</h2>{canEdit && <button className="btn primary" onClick={openCreate}>Create {module.title.toLowerCase()}</button>}</section>;
   return <div className="tablewrap"><table className="table"><thead><tr><th>Name</th><th>Project</th><th>Status / Type</th><th>Priority / Date</th><th>Actions</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><div style={{fontWeight:700}}>{recordTitle(r)}</div><div className="muted" style={{marginTop:4,maxWidth:360}}>{(r.description||r.summary||r.rationale||r.context||"").slice(0,110)}</div></td><td>{projectName(r.project_id)}</td><td><span className="tag">{humanStatus(r.status||r.kind||"Saved")}</span></td><td>{r.priority?<span className={`tag ${priorityClass(r.priority)}`}>{r.priority}</span>:safeDate(r.due_date||r.created_at)}</td><td><button className="btn" onClick={()=>setModal({module:page,row:r})}>{canEdit ? "Edit" : "View"}</button>{canEdit && <button className="btn ghost" onClick={()=>remove(page,r)}>Delete</button>}</td></tr>)}</tbody></table></div>;
 }
 const knowledge = knowledgeViews.some((item) => item.view === page);
 const createLabel = page === "tasks" && !projects.length ? null : configs[page]?.title;
 const shortcuts: Command[] = (["dashboard", "projects", "my-tasks", "tasks", "ideas", "research", "decisions", "milestones", "copilot", "settings"] as const)
   .map((view) => ({ id: view, label: `Go to ${view === "ideas" ? "Ideas" : view === "research" ? "Research" : view === "decisions" ? "Decisions" : titles[view]}`, run: () => navigate(view) }));
 if (canEdit) {
   shortcuts.push({ id: "plan", label: "Plan a project", run: () => setPlanOpen(true) });
   for (const [module, label] of [["projects", "New project"], ["tasks", "New task"], ["milestones", "New milestone"],
                                ["ideas", "New idea"], ["research", "New research"], ["decisions", "New decision"]]) {
     if (module === "tasks" && !projects.length) continue;
     shortcuts.push({ id: `new-${module}`, label, run: () => setModal({
       module, row: selectedProjectId && module !== "projects" ? { project_id: selectedProjectId } : undefined,
     }) });
   }
 }
 return <AppShell view={page} onNavigate={navigate} controls={controls} workspaceName={workspace?.name || "Personal workspace"} query={query} onQuery={setQuery} onSearch={runSearch} showCopilot={Boolean(workspaceId)}
    onCommands={workspaceId ? () => setCommandsOpen(true) : undefined}>
    {workspace?.is_demo && <p className="notice">Demo workspace · Private sample project and records</p>}
    {notice && <div className="notice hq-feedback" role="status">{notice}</div>}
    {error && <div className="notice hq-feedback hq-error" role="alert">{error}</div>}
    {searchResults ? <SearchResults result={searchResults} onClose={closeSearch} onOpen={openSearchItem} projectName={projectName} /> : <>
      <div className="pagehead">
       <div><h1>{titles[page]}</h1>{descriptions[page] && <p className="subtitle">{descriptions[page]}</p>}</div>
       {loadStatus === "ready" && canEdit && createLabel && !(page === "projects" && selectedProjectId) && <div className="portfolio-actions">
         {workspaceId && page === "projects" && <button className="btn" onClick={() => setPlanOpen(true)}>Plan a project</button>}
         <button className="btn primary" onClick={openCreate}>New {createLabel.toLowerCase()}</button>
       </div>}
      </div>
      {knowledge && <nav className="hq-subnav" aria-label="Knowledge views">{knowledgeViews.map(({view,label}) => <button className="workspace-tab" aria-current={page === view ? "page" : undefined} key={view} onClick={() => navigate(view)}>{label}</button>)}</nav>}
      {(page === "projects" && !selectedProjectId || page === "milestones") && <nav className="hq-subnav" aria-label="Project views"><button className="workspace-tab" aria-current={page === "projects" ? "page" : undefined} onClick={() => navigate("projects")}>All projects</button><button className="workspace-tab" aria-current={page === "milestones" ? "page" : undefined} onClick={() => navigate("milestones")}>Milestones</button></nav>}
      {loadStatus === "loading" ? <div className="loading" role="status">Loading your workspace…</div>
        : loadStatus === "failed" ? <button className="btn" onClick={() => {setViewLoad({page,status:"loading"});void load();}}>Retry loading</button>
        : renderModule()}
    </>}
  {modal&&<RecordModal key={`${modal.module}:${modal.row?.id ?? "new"}`} readOnly={!canEdit} module={modal.module}
    row={modal.row} projects={projects} tasks={allTasks}
    assignToMe={modal.assignToMe} onClose={()=>setModal(null)}
    onSave={async(data)=>{await mutate(modal.module,modal.assignToMe ? {...data,assign_to_me:true} : data,modal.row?.id)}}
    renderDetails={workspaceId && modal.row?.id && isLinkKind(modal.module) ? (locked, navigateRecord) => <>
      {modal.module === "tasks" && <TaskBreakdown taskId={modal.row?.id} projectId={modal.row?.project_id}
        api={API} request={request} readOnly={!canEdit} locked={locked}
        onChange={async () => { await load(); if (selectedProjectId) await loadProject(); }} />}
      <KnowledgeDetails api={API} request={request} kind={modal.module as LinkKind} id={modal.row?.id} locked={locked}
        readOnly={!canEdit} onBookmark={() => setKnowledgeRevision((value) => value + 1)}
        onOpen={(module,row) => navigateRecord(() => setModal({module,row}))} />
    </> : undefined} />}
  {commandsOpen && <CommandPalette api={API} request={request} shortcuts={shortcuts} onRecord={openSearchItem}
    onClose={() => setCommandsOpen(false)} />}
  {planOpen && canEdit && <ProjectPlan api={API} request={request} onClose={() => setPlanOpen(false)}
    onCreated={(id) => { setPlanOpen(false); setNotice("Project created from your reviewed plan."); openProject(id); void load(); }} />}
 </AppShell>;
}

function ProjectWorkspace({canEdit, showBriefing, request, data, tab, setTab, onBack, onEdit, onDelete,
 onCreateTask, onStartTask, onEditTask, onEditResearch, onEditDecision, onEditMilestone}: {
 canEdit:boolean; showBriefing:boolean; request:(url:string, init?:RequestInit)=>Promise<Response>; data:AnyRow;
 tab:ProjectTab; setTab:(tab:ProjectTab)=>void; onBack:()=>void; onEdit:()=>void; onDelete:()=>void;
 onCreateTask:()=>void; onStartTask:(row:AnyRow)=>Promise<void>; onEditTask:(row:AnyRow)=>void;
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
   <div className="workspace-hero">
     <div className="project-symbol">{String(p.name || "P").slice(0,1).toUpperCase()}</div>
     <div className="workspace-hero-copy">
       <div className="eyebrow">PROJECT WORKSPACE · {p.area || "GENERAL"}</div>
       <h2>{p.name}</h2><p>{p.description || "Add a description to clarify the goal of this project."}</p>
       <div className="pillrow">
         <span className={`tag ${p.status === "blocked" ? "bad" : p.status === "active" ? "good" : ""}`}>{humanStatus(p.status)}</span>
         <span className="tag">{p.priority}</span>
         {p.target_date && <span className="tag">Target · {calendarDateLabel(p.target_date)}</span>}
       </div>
     </div>
     {canEdit && <div className="pillrow"><button className="btn" onClick={onEdit}>Edit project</button>
       <button className="btn" onClick={onDelete}>Delete project</button></div>}
   </div>
   <nav className="workspace-tabs" aria-label="Project tabs">
     {projectTabs.filter((item) => showBriefing || item !== "Briefing").map((item) =>
       <button key={item} className={`workspace-tab ${tab === item ? "selected" : ""}`} aria-current={tab === item ? "page" : undefined}
         onClick={() => setTab(item)}>{item}{item === "Tasks" && <span aria-hidden="true">{tasks.length}</span>}</button>)}
   </nav>
   {tab === "Overview" && <ProjectOverview project={p} metrics={data.metrics} recent={data.recent_activity} entries={data.schedule}
     onTasks={() => setTab("Tasks")} onMilestones={() => setTab("Milestones")} onSchedule={() => setTab("Schedule")} onEdit={canEdit ? onEdit : undefined} />}
   {tab === "Schedule" && <ProjectSchedule key={p.id} entries={data.schedule} today={data.metrics.as_of} onOpen={openScheduleEntry} />}
   {tab === "Report" && <ProjectReport key={p.id} project={p} metrics={data.metrics} entries={data.schedule} />}
   {tab === "Briefing" && (showBriefing ? <ProjectBriefing key={p.id} project={p} api={API} request={request} asOf={data.metrics.as_of} />
     : <p className="muted">Sign in and select a workspace to use project briefings.</p>)} {tab==='Tasks'&&<ProjectTasks tasks={tasks} canEdit={canEdit} onAdd={onCreateTask} onEdit={onEditTask} onStart={onStartTask} />}
 {tab==='Research'&&<div className="panel"><div className="sectionhead"><h3>Research library</h3><span className="tag">{(data.research||[]).length} sources</span></div>{(data.research||[]).map((r:AnyRow)=><div className="listline" key={r.id}><div><strong>{r.title}</strong><p className="muted small">{r.summary}</p>{r.url&&<a className="textlink" href={r.url} target="_blank" rel="noreferrer">Open source ↗</a>}</div><button className="btn" onClick={()=>onEditResearch(r)}>{canEdit ? "Edit" : "View"}</button></div>)}{!(data.research||[]).length&&<div className="empty">Research items for this project will appear here.</div>}</div>}
 {tab==='Decisions'&&<div className="panel"><div className="sectionhead"><h3>Decision log</h3><span className="tag">{(data.decisions||[]).length} decisions</span></div>{(data.decisions||[]).map((d:AnyRow)=><div className="decision-card" key={d.id}><strong>{d.title}</strong><p className="muted small">{d.context}</p><div className="decision-choice"><span className="tiny muted">CHOSEN OPTION</span><div>{d.chosen_option||'Not recorded'}</div></div><p className="small">{d.rationale}</p><button className="btn" onClick={()=>onEditDecision(d)}>{canEdit ? "Edit decision" : "View decision"}</button></div>)}{!(data.decisions||[]).length&&<div className="empty">Document important choices so future contributors understand why.</div>}</div>}
 {tab==='Milestones'&&<div className="panel"><div className="sectionhead"><h3>Milestone progress</h3><span className="tag">{data.metrics.milestones.done} / {data.metrics.milestones.total} complete</span></div>{(data.milestones||[]).map((m:AnyRow)=><div className="listline" key={m.id}><div><strong>{m.title}</strong><div className="muted small">{m.description}</div></div><div className="pillrow"><span className="tag">{m.status}</span><span className="tag">{calendarDateLabel(m.due_date)}</span><button className="btn" onClick={()=>onEditMilestone(m)}>{canEdit ? "Edit" : "View"}</button></div></div>)}{!(data.milestones||[]).length&&<div className="empty">Create milestones to define meaningful checkpoints.</div>}</div>}
 </div>
}

function Metric({label,value,note}:{label:string;value:any;note:string}){return <div className="metric"><div className="metriclabel">{label}</div><div className="metricvalue">{value??0}</div><div className="metricnote">{note}</div></div>}
