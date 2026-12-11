"use client";

import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AppShell, knowledgeViews, type View } from "./app-shell";
import { Copilot } from "./copilot";
import { ProjectTasks } from "./project-tasks";
import { ProjectCard, ProjectList, type Project } from "./project-list";
import { TaskBoard, type Task } from "./task-board";
import { RecordModal, configs } from "./record-editor";
import { IdentityGate } from "./identity";
import type { Workspace } from "./workspaces";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
type AnyRow = Record<string, any>;
const titles: Record<View, string> = {
 dashboard:"Overview", projects:"Projects", tasks:"Tasks", ideas:"Knowledge", research:"Knowledge",
 decisions:"Knowledge", milestones:"Milestones", ai:"Local assistant", copilot:"Copilot", activity:"Activity", settings:"Settings",
};
const descriptions: Partial<Record<View,string>> = {
 dashboard:"See what is underway and what needs your attention.", projects:"Track progress and open project details.",
 tasks:"Plan work and move tasks through the board.", ideas:"Capture ideas, collect research, and record decisions.",
 research:"Capture ideas, collect research, and record decisions.", decisions:"Capture ideas, collect research, and record decisions.",
 milestones:"Keep track of important dates across projects.", ai:"Get suggestions from the workspace’s existing planning rules.",
 copilot:"Get read-only suggestions from a local model using the project you select.",
};
function safeDate(value:any){if(!value)return "No date";try{return new Date(value).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}catch{return value}}
function humanStatus(s:any){return String(s||"—").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase())}
function priorityClass(s:any){return s==="P0"?"bad":s==="P1"?"warn":" "}
export default function Home(){
 return <IdentityGate api={API} renderDashboard={(workspace, controls, members) => (
  <ProjectDashboard key={workspace?.id ?? "legacy"} workspace={workspace} controls={controls} members={members} />
 )} />;
}

function ProjectDashboard({workspace, controls, members}: {workspace?: Workspace; controls?: ReactNode; members?: ReactNode}){
 const workspaceId = workspace?.id;
 const canEdit = workspace?.role !== "viewer";
 const request = useCallback((url: string, init?: RequestInit) => {
   if (!workspaceId) return fetch(url, init);
   const headers = new Headers(init?.headers);
   headers.set("X-Workspace-ID", workspaceId);
   return fetch(url, {...init, headers, credentials: "include", cache: "no-store"});
 }, [workspaceId]);
 const [page,setPage]=useState<View>("dashboard");
 const currentView = useRef<View>("dashboard");
 const activeLoad = useRef<AbortController | null>(null);
 const [overview,setOverview]=useState<AnyRow|null>(null);
 const [rows,setRows]=useState<AnyRow[]>([]);
 const [allTasks,setAllTasks]=useState<Task[]>([]);
 const [projects,setProjects]=useState<Project[]>([]);
 const [loadStatus,setLoadStatus]=useState<"loading" | "ready" | "failed">("loading");
 const [error,setError]=useState("");
 const [query,setQuery]=useState("");
 const [searchResults,setSearchResults]=useState<AnyRow[]|null>(null);
 const [modal,setModal]=useState<{module:string;row?:AnyRow}|null>(null);
 const [notice,setNotice]=useState("");
 const [chat,setChat]=useState("");
 const [chatInput,setChatInput]=useState("");
 const [chatProject,setChatProject]=useState("");
 const [chatAnswer,setChatAnswer]=useState<AnyRow|null>(null);
 const [notionStatus,setNotionStatus]=useState<AnyRow|null>(null);
 const [selectedProjectId,setSelectedProjectId]=useState("");
 const [workspaceData,setWorkspaceData]=useState<AnyRow|null>(null);
 const [workspaceTab,setWorkspaceTab]=useState("Overview");
 const [syncing,setSyncing]=useState(false);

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
     const [summary, portfolio, tasks, records] = await Promise.all([
       request(`${API}/api/overview`, init), request(`${API}/api/projects`, init),
       request(`${API}/api/tasks`, init), modulePath ? request(`${API}/api/${modulePath}`, init) : null,
     ]);
     if (!summary.ok || !portfolio.ok || !tasks.ok || (records && !records.ok)) {
       throw new Error("Could not load workspace data. Check the connection and your workspace access.");
     }
     const [nextOverview, nextProjects, nextTasks, nextRows] = await Promise.all([
       summary.json(), portfolio.json(), tasks.json(), records?.json(),
     ]);
     if (controller.signal.aborted) return;
     setOverview(nextOverview);
     setProjects(nextProjects.items ?? []);
     setAllTasks(nextTasks.items ?? []);
     setRows(nextRows?.items ?? []);
     setLoadStatus("ready");
   } catch (cause) {
     if (controller.signal.aborted) return;
     setError(cause instanceof Error ? cause.message : "Could not load workspace data.");
     setLoadStatus((status) => status === "ready" ? status : "failed");
   }
 },[page, request]);
 useEffect(() => {
   void load();
   return () => activeLoad.current?.abort();
 }, [load]);
 useEffect(()=>{if(!workspaceId) request(`${API}/api/integrations/notion/status`).then(r=>r.json()).then(setNotionStatus).catch(()=>{})},[request,workspaceId]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(""),3500);return()=>clearTimeout(t)},[notice]);
 async function runSearch(e:FormEvent){e.preventDefault();if(!query.trim()){setSearchResults(null);return}try{const r=await request(`${API}/api/search?q=${encodeURIComponent(query)}`);if(!r.ok)throw new Error("Search failed.");setSearchResults((await r.json()).items||[])}catch{setError("Search failed.")}}
 async function mutate(module:string,payload:AnyRow,id?:string){
   const endpoint=configs[module].endpoint;const method=id?"PATCH":"POST";
   const r=await request(`${API}/api/${endpoint}${id?`/${id}`:""}`,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   if(!r.ok){const body=await r.json().catch(()=>({}));const detail = Array.isArray(body.detail) ? body.detail.map((issue: {loc?: string[]; msg?: string}) => [issue.loc?.at(-1)?.replaceAll("_", " "), issue.msg].filter(Boolean).join(": ")).join(". ") : body.detail;
     throw new Error(typeof detail === "string" ? detail : "Could not save the record.");}
   const createdProject = module === "projects" && !id ? await r.json() : null;
   setModal(null);
   setNotice(`${configs[module].title} ${id ? "updated" : "created"}`);
   await load();
   if (createdProject) {
     await openProject(createdProject.id, "Tasks");
   } else if (selectedProjectId) {
     const detail = await request(`${API}/api/projects/${selectedProjectId}/workspace`);
     if (detail.ok) setWorkspaceData(await detail.json());
   }
 }
 async function remove(module:string,row:AnyRow){
   if(!confirm(`Delete "${row.name||row.title}"? This cannot be undone.`))return;
   const r=await request(`${API}/api/${configs[module].endpoint}/${row.id}`,{method:"DELETE"});
   if(!r.ok){const body=await r.json().catch(()=>({}));setError(body.detail||"Delete failed.");return;}if(module==="projects"&&selectedProjectId===row.id){setSelectedProjectId("");setWorkspaceData(null)}setNotice("Record deleted");await load();
 }
 async function askAI(e:FormEvent){
   e.preventDefault();if(!chatInput.trim())return;setChat("Thinking from current local project records…");setChatAnswer(null);
   try{const r=await request(`${API}/api/ai/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:chatInput,project_id:chatProject})});const d=await r.json();setChatAnswer(d);setChat(d.answer||"No answer returned.");}
   catch{setChat("AI endpoint unavailable. Check the backend.");}
 }
 const projectName=(id:string)=>projects.find(p=>p.id===id)?.name||"Unassigned";
 async function openProject(id: string, tab = "Overview") {
   try {
     const response = await request(`${API}/api/projects/${id}/workspace`);
     if (!response.ok) throw new Error("Could not open the project.");
     const detail = await response.json();
     setSelectedProjectId(id);
     setWorkspaceTab(tab);
     setWorkspaceData(detail);
     changeView("projects");
   } catch (cause) {
     setError(cause instanceof Error ? cause.message : "Could not open the project.");
   }
 }
 async function syncNotion(){if(workspaceId)return;setSyncing(true);setError("");try{const r=await request(`${API}/api/integrations/notion/sync-all`,{method:"POST"});const d=await r.json();if(!r.ok)throw new Error(d.detail||"Notion sync failed");const summary=(d.results||[]).map((x:AnyRow)=>x.error?`${x.entity_type}: ${x.error}`:x.skipped?`${x.entity_type}: skipped (not configured)`:`${x.entity_type}: +${x.pulled||0} pulled, +${x.pushed||0} created, +${x.pushed_updates||0} updates pushed${x.conflicts?.length?`, ${x.conflicts.length} conflict(s)`:""}`).join(" · ");setNotice(summary||"Notion sync finished");await load();const ns=await request(`${API}/api/integrations/notion/status`);setNotionStatus(await ns.json());}catch(e:any){setError(e.message||"Notion sync failed")}finally{setSyncing(false)}}
 const recordTitle=(r:AnyRow)=>r.name||r.title||r.summary||r.action||"Untitled";
 function changeView(view: View) {
   if (currentView.current === view) return;
   currentView.current = view;
   activeLoad.current?.abort();
   setLoadStatus("loading");
   setPage(view);
 }
 function navigate(view: View) {
   changeView(view);
   setSearchResults(null);
   if (view === "projects") { setSelectedProjectId(""); setWorkspaceData(null); }
 }
 function openCreate(){if(configs[page])setModal({module:page==="tasks"&&!projects.length?"projects":page})}
 function renderDashboard(){
   if(!overview)return null;
   return <>
    <div className="grid">
     <Metric label="ACTIVE PROJECTS" value={overview.projects_active} note={`${overview.projects_total} projects in portfolio`}/>
     <Metric label="OPEN TASKS" value={overview.tasks_open} note={`${overview.tasks_done} completed`}/>
     <Metric label="IDEAS IN INBOX" value={overview.ideas_inbox} note="Ready for triage"/>
     <Metric label="RESEARCH ITEMS" value={overview.research_total} note="Saved knowledge"/>
    </div>
    <div className="section">
     <div className="sectionhead"><h2>Projects</h2><button className="btn" onClick={()=>navigate("projects")}>View all projects</button></div>
     {overview.projects_total ? <div className="projectgrid">{(overview.projects || []).map((p: Project) => <ProjectCard key={p.id} project={p} onOpen={() => openProject(p.id)} />)}</div> : <section className="empty"><h2>{canEdit ? "Create your first project" : "No projects yet"}</h2><p>{canEdit ? "Start with a goal, then add tasks as you work." : "Projects will appear here when your team adds them."}</p>{canEdit && <button className="btn primary" onClick={() => setModal({module:"projects"})}>Create project</button>}</section>}
    </div>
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
   if(page==="copilot")return <Copilot api={API} projects={projects} request={request} />;
   if(page==="projects" && selectedProjectId && workspaceData) return <ProjectWorkspace canEdit={canEdit} data={workspaceData} tab={workspaceTab} setTab={setWorkspaceTab} onBack={()=>{setSelectedProjectId("");setWorkspaceData(null)}} onDelete={()=>remove("projects",workspaceData.project)} onEdit={()=>setModal({module:"projects",row:workspaceData.project})} onCreateTask={()=>setModal({module:"tasks",row:{project_id:selectedProjectId,status:"Todo"}})} onStartTask={async (task) => { await mutate("tasks",{status:"In Progress"},task.id); setNotice("Task moved to In Progress"); }} onEditTask={(r:AnyRow)=>setModal({module:"tasks",row:r})} onEditResearch={(r:AnyRow)=>setModal({module:"research",row:r})} onEditDecision={(r:AnyRow)=>setModal({module:"decisions",row:r})} onEditMilestone={(r:AnyRow)=>setModal({module:"milestones",row:r})} />;
   if(page==="ai")return <div className="grid3">
    <div className="panel"><div className="eyebrow">PROJECT COPILOT</div><h2>Ask your workspace</h2><p className="muted small">Suggestions use local planning rules and the project context you choose.</p><form onSubmit={askAI} className="stack"><label className="field">Project context<select value={chatProject} onChange={e=>setChatProject(e.target.value)}><option value="">Entire portfolio</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field">What do you want to know?<textarea value={chatInput} onChange={e=>setChatInput(e.target.value)} placeholder="What should I work on next? Which projects are blocked? Summarize this project…" /></label><button className="btn primary" type="submit">Ask Project HQ ↗</button></form></div>
    <div className="panel" style={{gridColumn:"span 2"}}><div className="sectionhead"><h2>Response</h2><span className="tag">Local starter</span></div>{chat?<div className="chatbubble">{chat}</div>:<div className="empty">Your answer and source information will appear here.</div>}{chatAnswer&&<p className="muted small" style={{marginTop:12}}>Sources: {chatAnswer.sources?.join(", ")}<br/>{chatAnswer.disclaimer}</p>}</div>
   </div>;
   if(page==="settings")return <div className="settings-stack">
    <section className="panel"><h2>{workspace?.name || "Local workspace"}</h2>{workspace && <p className="muted">Your role is <strong>{humanStatus(workspace.role)}</strong>.</p>}<button className="btn" onClick={() => navigate("ai")}>Open local assistant</button></section>
    {members}
    {!workspaceId && <section className="panel"><h2>Notion sync</h2>{notionStatus?.configured ? <button className="btn primary" disabled={syncing} onClick={syncNotion}>{syncing ? "Syncing…" : "Sync configured databases"}</button> : <p className="muted">Set the Notion token and database IDs in the local backend configuration to enable sync.</p>}</section>}
   </div>;
   if(page==="activity")return <div className="panel">{rows.length?<div className="stack">{rows.map(r=><div key={r.id} className="rowbetween" style={{padding:"10px 0",borderBottom:"1px solid var(--line)"}}><div><div>{r.summary}</div><div className="muted small">{r.entity_type} · {r.action}</div></div><span className="muted small">{safeDate(r.created_at)}</span></div>)}</div>:<div className="empty">No activity yet.</div>}</div>;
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
 return <AppShell view={page} onNavigate={navigate} controls={controls} workspaceName={workspace?.name || "Personal workspace"} query={query} onQuery={setQuery} onSearch={runSearch} showCopilot={Boolean(workspaceId)}>
    {notice && <div className="notice hq-feedback" role="status">{notice}</div>}
    {error && <div className="notice hq-feedback hq-error" role="alert">{error}</div>}
    {searchResults?<><div className="pagehead"><div><div className="eyebrow">GLOBAL SEARCH</div><h1>Results for “{query}”</h1><div className="subtitle">{searchResults.length} result(s)</div></div><button className="btn" onClick={()=>setSearchResults(null)}>Close results</button></div>{searchResults.length?<div className="tablewrap"><table className="table"><thead><tr><th>Result</th><th>Type</th><th>Project</th></tr></thead><tbody>{searchResults.map((r,i)=><tr key={`${r.entity_type}-${r.id}-${i}`}><td>{r.display_title}</td><td><span className="tag">{r.entity_type}</span></td><td>{projectName(r.project_id)}</td></tr>)}</tbody></table></div>:<div className="empty">No matching records.</div>}</>:<>
      <div className="pagehead">
       <div><h1>{titles[page]}</h1>{descriptions[page] && <p className="subtitle">{descriptions[page]}</p>}</div>
       {loadStatus === "ready" && canEdit && createLabel && !(page === "projects" && selectedProjectId) && <button className="btn primary" onClick={openCreate}>New {createLabel.toLowerCase()}</button>}
      </div>
      {knowledge && <nav className="hq-subnav" aria-label="Knowledge views">{knowledgeViews.map(({view,label}) => <button className="workspace-tab" aria-current={page === view ? "page" : undefined} key={view} onClick={() => navigate(view)}>{label}</button>)}</nav>}
      {(page === "projects" && !selectedProjectId || page === "milestones") && <nav className="hq-subnav" aria-label="Project views"><button className="workspace-tab" aria-current={page === "projects" ? "page" : undefined} onClick={() => navigate("projects")}>All projects</button><button className="workspace-tab" aria-current={page === "milestones" ? "page" : undefined} onClick={() => navigate("milestones")}>Milestones</button></nav>}
      {loadStatus === "loading" ? <div className="loading" role="status">Loading your workspace…</div>
        : loadStatus === "failed" ? <button className="btn" onClick={() => {setLoadStatus("loading");void load();}}>Retry loading</button>
        : renderModule()}
    </>}
  {modal&&<RecordModal readOnly={!canEdit} module={modal.module} row={modal.row} projects={projects} tasks={allTasks} onClose={()=>setModal(null)} onSave={async(data)=>{await mutate(modal.module,data,modal.row?.id)}}/>}
 </AppShell>;
}

function ProjectWorkspace({canEdit,data,tab,setTab,onBack,onEdit,onDelete,onCreateTask,onStartTask,onEditTask,onEditResearch,onEditDecision,onEditMilestone}:{canEdit:boolean;data:AnyRow;tab:string;setTab:(x:string)=>void;onBack:()=>void;onEdit:()=>void;onDelete:()=>void;onCreateTask:()=>void;onStartTask:(r:AnyRow)=>Promise<void>;onEditTask:(r:AnyRow)=>void;onEditResearch:(r:AnyRow)=>void;onEditDecision:(r:AnyRow)=>void;onEditMilestone:(r:AnyRow)=>void}){
 const p=data.project; const tasks=data.tasks||[]; const open=tasks.filter((t:AnyRow)=>!['Done','Completed'].includes(t.status)).length; const tabs=['Overview','Tasks','Research','Decisions','Milestones'];
 return <div className="workspace-page"><button className="textbtn backbtn" onClick={onBack}>← All projects</button><div className="workspace-hero"><div className="project-symbol">{String(p.name||'P').slice(0,1).toUpperCase()}</div><div className="workspace-hero-copy"><div className="eyebrow">PROJECT WORKSPACE · {p.area||'GENERAL'}</div><h2>{p.name}</h2><p>{p.description||'Add a description to clarify the goal of this project.'}</p><div className="pillrow"><span className={`tag ${p.status==='blocked'?'bad':p.status==='active'?'good':''}`}>{humanStatus(p.status)}</span><span className="tag">{p.priority}</span>{p.target_date&&<span className="tag">Target · {safeDate(p.target_date)}</span>}</div></div>{canEdit && <div className="pillrow"><button className="btn" onClick={onEdit}>Edit project</button><button className="btn" onClick={onDelete}>Delete project</button></div>}</div><div className="workspace-tabs">{tabs.map(t=><button key={t} className={`workspace-tab ${tab===t?'selected':''}`} aria-current={tab===t?"page":undefined} onClick={()=>setTab(t)}>{t}{t==='Tasks'&&<span>{tasks.length}</span>}</button>)}</div>
 {tab==='Overview'&&<div className="workspace-stats"><div className="mini-stat"><span className="muted tiny">PROGRESS</span><strong>{p.progress||0}%</strong><div className="progress"><div style={{width:`${Math.min(100,Math.max(0,p.progress||0))}%`}}/></div></div><div className="mini-stat"><span className="muted tiny">OPEN TASKS</span><strong>{open}</strong><span className="tiny muted">of {tasks.length} total</span></div><div className="mini-stat"><span className="muted tiny">RESEARCH</span><strong>{(data.research||[]).length}</strong><span className="tiny muted">saved sources</span></div><div className="mini-stat"><span className="muted tiny">MILESTONES</span><strong>{(data.milestones||[]).length}</strong><span className="tiny muted">planned checkpoints</span></div></div>}
 {tab==='Overview'&&<div className="grid3 workspace-section"><div className="panel"><div className="eyebrow">NEXT ACTION</div><h3>{p.next_action||'Choose the next concrete action'}</h3><p className="muted small">Keep the next action specific and small enough to execute.</p>{canEdit && <button className="btn" onClick={onEdit}>Update project</button>}</div><div className="panel"><div className="eyebrow">TASK SNAPSHOT</div><h3>{open} tasks remain</h3><p className="muted small">{tasks.filter((t:AnyRow)=>t.status==='Blocked').length} blocked · {tasks.filter((t:AnyRow)=>t.status==='Done').length} complete</p><button className="btn" onClick={()=>setTab('Tasks')}>View project tasks</button></div><div className="panel"><div className="eyebrow">PROJECT DOCUMENTS</div><h3>{p.documents_url?'Documents linked':'No document link yet'}</h3><p className="muted small">Add a Drive folder, Notion page, specification or project brief URL.</p>{p.documents_url&&<a className="btn inlinebtn" href={p.documents_url} target="_blank" rel="noreferrer">Open documents ↗</a>}</div><div className="panel wide-panel"><div className="sectionhead"><h3>Upcoming milestones</h3><button className="textbtn" onClick={()=>setTab('Milestones')}>View all →</button></div>{(data.milestones||[]).slice(0,4).map((m:AnyRow)=><div className="listline" key={m.id}><div><strong>{m.title}</strong><div className="tiny muted">{m.description}</div></div><span className="tag">{m.due_date?safeDate(m.due_date):m.status}</span></div>)}{!(data.milestones||[]).length&&<p className="muted small">Add milestones to make progress visible.</p>}</div></div>}
 {tab==='Tasks'&&<ProjectTasks tasks={tasks} canEdit={canEdit} onAdd={onCreateTask} onEdit={onEditTask} onStart={onStartTask} />}
 {tab==='Research'&&<div className="panel"><div className="sectionhead"><h3>Research library</h3><span className="tag">{(data.research||[]).length} sources</span></div>{(data.research||[]).map((r:AnyRow)=><div className="listline" key={r.id}><div><strong>{r.title}</strong><p className="muted small">{r.summary}</p>{r.url&&<a className="textlink" href={r.url} target="_blank" rel="noreferrer">Open source ↗</a>}</div><button className="btn" onClick={()=>onEditResearch(r)}>{canEdit ? "Edit" : "View"}</button></div>)}{!(data.research||[]).length&&<div className="empty">Research items for this project will appear here.</div>}</div>}
 {tab==='Decisions'&&<div className="panel"><div className="sectionhead"><h3>Decision log</h3><span className="tag">{(data.decisions||[]).length} decisions</span></div>{(data.decisions||[]).map((d:AnyRow)=><div className="decision-card" key={d.id}><strong>{d.title}</strong><p className="muted small">{d.context}</p><div className="decision-choice"><span className="tiny muted">CHOSEN OPTION</span><div>{d.chosen_option||'Not recorded'}</div></div><p className="small">{d.rationale}</p><button className="btn" onClick={()=>onEditDecision(d)}>{canEdit ? "Edit decision" : "View decision"}</button></div>)}{!(data.decisions||[]).length&&<div className="empty">Document important choices so future contributors understand why.</div>}</div>}
 {tab==='Milestones'&&<div className="panel"><div className="sectionhead"><h3>Milestone timeline</h3><span className="tag">{(data.milestones||[]).length} milestones</span></div>{(data.milestones||[]).map((m:AnyRow)=><div className="listline" key={m.id}><div><strong>{m.title}</strong><div className="muted small">{m.description}</div></div><div className="pillrow"><span className="tag">{m.status}</span><span className="tag">{safeDate(m.due_date)}</span><button className="btn" onClick={()=>onEditMilestone(m)}>{canEdit ? "Edit" : "View"}</button></div></div>)}{!(data.milestones||[]).length&&<div className="empty">Create milestones to define meaningful checkpoints.</div>}</div>}
 </div>
}

function Metric({label,value,note}:{label:string;value:any;note:string}){return <div className="metric"><div className="metriclabel">{label}</div><div className="metricvalue">{value??0}</div><div className="metricnote">{note}</div></div>}
