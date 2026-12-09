"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { IdentityGate } from "./identity";
import type { Workspace } from "./workspaces";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
type AnyRow = Record<string, any>;
type ModuleKey = "dashboard"|"projects"|"tasks"|"ideas"|"research"|"decisions"|"milestones"|"ai"|"activity"|"settings";
const nav: {key:ModuleKey;label:string;icon:string;group:string}[] = [
 {key:"dashboard",label:"Overview",icon:"◫",group:"WORKSPACE"},
 {key:"projects",label:"Projects",icon:"▦",group:"WORKSPACE"},
 {key:"tasks",label:"Tasks",icon:"✓",group:"WORKSPACE"},
 {key:"ideas",label:"Idea Inbox",icon:"✳",group:"WORKSPACE"},
 {key:"research",label:"Research",icon:"⌕",group:"KNOWLEDGE"},
 {key:"decisions",label:"Decisions",icon:"◇",group:"KNOWLEDGE"},
 {key:"milestones",label:"Milestones",icon:"⚑",group:"KNOWLEDGE"},
 {key:"ai",label:"AI HQ",icon:"✧",group:"INTELLIGENCE"},
 {key:"activity",label:"Activity",icon:"↗",group:"INTELLIGENCE"},
 {key:"settings",label:"Settings",icon:"⚙",group:"SYSTEM"},
];
const titles:Record<ModuleKey,string>={dashboard:"Command Center",projects:"Projects",tasks:"Task Manager",ideas:"Idea Inbox",research:"Research Library",decisions:"Decision Log",milestones:"Milestones",ai:"AI HQ",activity:"Activity",settings:"System Settings"};
const configs:Record<string,{endpoint:string;title:string;fields:{name:string;label:string;type?:string;required?:boolean;full?:boolean;options?:string[]}[]}> = {
 projects:{endpoint:"projects",title:"Project",fields:[
  {name:"name",label:"Project name",required:true},{name:"area",label:"Area"},
  {name:"status",label:"Status",type:"select",options:["planning","active","blocked","paused","completed"]},
  {name:"priority",label:"Priority",type:"select",options:["P0","P1","P2","P3"]},
  {name:"progress",label:"Progress (0–100)",type:"number"},
  {name:"target_date",label:"Target date",type:"date"},
  {name:"documents_url",label:"Project documents URL",type:"url",full:true},
  {name:"description",label:"Description",type:"textarea",full:true},
  {name:"next_action",label:"Next action",type:"textarea",full:true}]},
 tasks:{endpoint:"tasks",title:"Task",fields:[
  {name:"title",label:"Task title",required:true},{name:"project_id",label:"Project",type:"project",required:true},
  {name:"status",label:"Status",type:"select",options:["Backlog","Todo","In Progress","Blocked","Review","Done"]},
  {name:"priority",label:"Priority",type:"select",options:["P0","P1","P2","P3"]},
  {name:"assignee",label:"Assignee"},{name:"due_date",label:"Due date",type:"date"},
  {name:"depends_on",label:"Depends on (select prerequisite tasks)",type:"dependencies",full:true},{name:"document_url",label:"Task document URL",type:"url",full:true},
  {name:"description",label:"Description",type:"textarea",full:true}]},
 ideas:{endpoint:"ideas",title:"Idea",fields:[
  {name:"title",label:"Idea title",required:true},{name:"category",label:"Category"},
  {name:"status",label:"Status",type:"select",options:["Inbox","Evaluating","Accepted","Rejected","Converted","Archived"]},
  {name:"impact",label:"Impact (1–10)",type:"number"},{name:"effort",label:"Effort (1–10)",type:"number"},
  {name:"project_id",label:"Related project",type:"project"},
  {name:"description",label:"Description",type:"textarea",full:true}]},
 research:{endpoint:"research",title:"Research item",fields:[
  {name:"title",label:"Title",required:true},{name:"kind",label:"Type",type:"select",options:["Paper","Article","Dataset","Documentation","Patent","Report","Technology"]},
  {name:"url",label:"Source URL",type:"url",full:true},{name:"project_id",label:"Related project",type:"project"},
  {name:"tags",label:"Tags (comma separated)"},{name:"summary",label:"Summary / key findings",type:"textarea",full:true}]},
 decisions:{endpoint:"decisions",title:"Decision",fields:[
  {name:"title",label:"Decision question",required:true},{name:"project_id",label:"Project",type:"project"},
  {name:"chosen_option",label:"Chosen option",type:"textarea",full:true},{name:"context",label:"Context",type:"textarea",full:true},
  {name:"rationale",label:"Rationale",type:"textarea",full:true}]},
 milestones:{endpoint:"milestones",title:"Milestone",fields:[
  {name:"title",label:"Milestone",required:true},{name:"project_id",label:"Project",type:"project"},
  {name:"due_date",label:"Target date",type:"date"},
  {name:"status",label:"Status",type:"select",options:["Planned","In Progress","At Risk","Done"]},
  {name:"description",label:"Description",type:"textarea",full:true}]}
};
function safeDate(value:any){if(!value)return "No date";try{return new Date(value).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}catch{return value}}
function humanStatus(s:any){return String(s||"—").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase())}
function priorityClass(s:any){return s==="P0"?"bad":s==="P1"?"warn":" "}
export default function Home(){
 return <IdentityGate api={API} renderDashboard={(workspace) => (
  <ProjectDashboard key={workspace?.id ?? "legacy"} workspace={workspace} />
 )} />;
}

function ProjectDashboard({workspace}: {workspace?: Workspace}){
 const workspaceId = workspace?.id;
 const request = useCallback((url: string, init?: RequestInit) => {
   if (!workspaceId) return fetch(url, init);
   const headers = new Headers(init?.headers);
   headers.set("X-Workspace-ID", workspaceId);
   return fetch(url, {...init, headers, credentials: "include", cache: "no-store"});
 }, [workspaceId]);
 const [page,setPage]=useState<ModuleKey>("dashboard");
 const [overview,setOverview]=useState<AnyRow|null>(null);
 const [rows,setRows]=useState<AnyRow[]>([]);
 const [allTasks,setAllTasks]=useState<AnyRow[]>([]);
 const [projects,setProjects]=useState<AnyRow[]>([]);
 const [loading,setLoading]=useState(true);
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
 const [taskStatusFilter,setTaskStatusFilter]=useState("All");
 const [taskPriorityFilter,setTaskPriorityFilter]=useState("All");
 const [taskQuery,setTaskQuery]=useState("");
 const [syncing,setSyncing]=useState(false);

 const load = useCallback(async()=>{
   setLoading(true);setError("");
   try{
     const [ov,pr,tr]=await Promise.all([request(`${API}/api/overview`),request(`${API}/api/projects`),request(`${API}/api/tasks`)]);
     if(!ov.ok||!pr.ok||!tr.ok)throw new Error("Could not load API data. Start the FastAPI backend on port 8000.");
     const o=await ov.json(), p=await pr.json(), t=await tr.json();setOverview(o);setProjects(p.items||[]);setAllTasks(t.items||[]);
     if(["projects","tasks","ideas","research","decisions","milestones"].includes(page)){
       const r=await request(`${API}/api/${configs[page].endpoint}`);
       if(!r.ok)throw new Error("Could not load this module.");
       setRows((await r.json()).items||[]);
     }else if(page==="activity"){
       const r=await request(`${API}/api/activity`);setRows((await r.json()).items||[]);
     }else setRows([]);
   }catch(e:any){setError(e.message||"API request failed.");}
   finally{setLoading(false);}
 },[page, request]);
 useEffect(()=>{load()},[load]);
 useEffect(()=>{if(!workspaceId) request(`${API}/api/integrations/notion/status`).then(r=>r.json()).then(setNotionStatus).catch(()=>{})},[request,workspaceId]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(""),3500);return()=>clearTimeout(t)},[notice]);
 async function runSearch(e:FormEvent){e.preventDefault();if(!query.trim()){setSearchResults(null);return}try{const r=await request(`${API}/api/search?q=${encodeURIComponent(query)}`);setSearchResults((await r.json()).items||[])}catch{setError("Search failed.")}}
 async function mutate(module:string,payload:AnyRow,id?:string){
   const endpoint=configs[module].endpoint;const method=id?"PATCH":"POST";
   const r=await request(`${API}/api/${endpoint}${id?`/${id}`:""}`,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   if(!r.ok){const body=await r.json().catch(()=>({}));throw new Error(body.detail||"Save failed");}
   setModal(null);setNotice(`${configs[module].title} ${id?"updated":"created"}`);await load();if(selectedProjectId){const wr=await request(`${API}/api/projects/${selectedProjectId}/workspace`);if(wr.ok)setWorkspaceData(await wr.json())}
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
 const groupedSearch=useMemo(()=>searchResults||[],[searchResults]);
 const activeNav=nav.find(n=>n.key===page);
 const projectName=(id:string)=>projects.find(p=>p.id===id)?.name||"Unassigned";
 async function openProject(id:string){setSelectedProjectId(id);setWorkspaceTab("Overview");try{const r=await request(`${API}/api/projects/${id}/workspace`);if(!r.ok)throw new Error("Could not open project workspace");setWorkspaceData(await r.json());setPage("projects")}catch(e:any){setError(e.message||"Could not open project")}}
 async function syncNotion(){if(workspaceId)return;setSyncing(true);setError("");try{const r=await request(`${API}/api/integrations/notion/sync-all`,{method:"POST"});const d=await r.json();if(!r.ok)throw new Error(d.detail||"Notion sync failed");const summary=(d.results||[]).map((x:AnyRow)=>x.error?`${x.entity_type}: ${x.error}`:x.skipped?`${x.entity_type}: skipped (not configured)`:`${x.entity_type}: +${x.pulled||0} pulled, +${x.pushed||0} created, +${x.pushed_updates||0} updates pushed${x.conflicts?.length?`, ${x.conflicts.length} conflict(s)`:""}`).join(" · ");setNotice(summary||"Notion sync finished");await load();const ns=await request(`${API}/api/integrations/notion/status`);setNotionStatus(await ns.json());}catch(e:any){setError(e.message||"Notion sync failed")}finally{setSyncing(false)}}
 const recordTitle=(r:AnyRow)=>r.name||r.title||r.summary||r.action||"Untitled";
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
     <div className="sectionhead"><h2>Project portfolio</h2><button className="btn" onClick={()=>setPage("projects")}>View all →</button></div>
     {!overview.projects_total&&<div className="panel empty"><h2>Create your first project</h2><p>Start with a goal, then add tasks and knowledge as you work.</p><button className="btn primary" onClick={()=>setModal({module:"projects"})}>＋ Create project</button></div>}<div className="projectgrid">{(overview.projects||[]).map((p:AnyRow)=><ProjectCard key={p.id} p={p} onOpen={()=>openProject(p.id)}/>)}</div>
    </div>
    <div className="grid3 section">
     <div className="panel"><div className="sectionhead"><h2>Focus queue</h2><span className="tag">Priority</span></div>
      {(overview.recent_activity||[]).slice(0,4).map((a:AnyRow)=><div className="rowbetween small" style={{padding:"9px 0",borderBottom:"1px solid var(--line)"}} key={a.id}><span>{a.summary}</span><span className="muted">{safeDate(a.created_at)}</span></div>)}
      {!overview.recent_activity?.length&&<p className="muted small">Activity appears here as you work.</p>}
     </div>
     <div className="panel"><div className="sectionhead"><h2>Quick capture</h2></div><p className="muted small">Get an idea out of your head and into the system.</p><button className="btn primary" onClick={()=>{setPage("ideas");setModal({module:"ideas"})}}>＋ Capture idea</button><button className="btn" style={{marginLeft:8}} onClick={()=>{setPage("tasks");setModal({module:projects.length?"tasks":"projects"})}}>＋ Add task</button></div>
     <div className="panel"><div className="sectionhead"><h2>Integration status</h2></div><div className="rowbetween small"><span>Notion</span><span className={`tag ${notionStatus?.configured?"good":"warn"}`}>{notionStatus?.configured?"Configured":"Not connected"}</span></div><p className="muted small" style={{marginTop:10}}>{workspaceId?"Notion sync is unavailable for shared workspaces.":notionStatus?.note||"Checking integration…"}</p><button className="btn" onClick={()=>setPage("settings")}>Configure →</button></div>
    </div>
   </>;
 }
 function renderModule(){
   if(page==="dashboard")return renderDashboard();
   if(page==="projects" && selectedProjectId && workspaceData) return <ProjectWorkspace data={workspaceData} tab={workspaceTab} setTab={setWorkspaceTab} onBack={()=>{setSelectedProjectId("");setWorkspaceData(null)}} onDelete={()=>remove("projects",workspaceData.project)} onEdit={()=>setModal({module:"projects",row:workspaceData.project})} onCreateTask={()=>setModal({module:"tasks",row:{project_id:selectedProjectId}})} onEditTask={(r:AnyRow)=>setModal({module:"tasks",row:r})} onEditResearch={(r:AnyRow)=>setModal({module:"research",row:r})} onEditDecision={(r:AnyRow)=>setModal({module:"decisions",row:r})} onEditMilestone={(r:AnyRow)=>setModal({module:"milestones",row:r})} />;
   if(page==="ai")return <div className="grid3">
    <div className="panel"><div className="eyebrow">PROJECT COPILOT</div><h2>Ask your workspace</h2><p className="muted small">This starter assistant answers from local project records. It does not call an external LLM yet.</p><form onSubmit={askAI} className="stack"><label className="field">Project context<select value={chatProject} onChange={e=>setChatProject(e.target.value)}><option value="">Entire portfolio</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field">What do you want to know?<textarea value={chatInput} onChange={e=>setChatInput(e.target.value)} placeholder="What should I work on next? Which projects are blocked? Summarize this project…" /></label><button className="btn primary" type="submit">Ask Project HQ ↗</button></form></div>
    <div className="panel" style={{gridColumn:"span 2"}}><div className="sectionhead"><h2>Response</h2><span className="tag">Local starter</span></div>{chat?<div className="chatbubble">{chat}</div>:<div className="empty">Your answer and source information will appear here.</div>}{chatAnswer&&<p className="muted small" style={{marginTop:12}}>Sources: {chatAnswer.sources?.join(", ")}<br/>{chatAnswer.disclaimer}</p>}</div>
   </div>;
   if(page==="settings")return <div className="grid3"><div className="panel"><div className="eyebrow">DATA LAYER</div><h2>Local workspace</h2><p className="muted small">Your records are stored in the database configured for this backend. The backend owns all integrations and secrets.</p><span className="tag good">API connected when data loads</span></div><div className="panel"><div className="eyebrow">NOTION SYNC</div><h2>{notionStatus?.configured?"Connection configured":"Connect your workspace"}</h2><p className="muted small">Token: {notionStatus?.token_present?"Present":"Missing"}<br/>Configured databases: {Object.values(notionStatus?.databases||{}).filter(Boolean).length}/6</p><p className="muted small">{workspaceId ? "Notion sync is unavailable for shared workspaces." : "Add NOTION_TOKEN and database IDs in the backend .env file, share each database with your Notion integration, then sync."}</p><button className="btn primary" disabled={Boolean(workspaceId)||syncing||!notionStatus?.configured} onClick={syncNotion}>{syncing?"Syncing…":"↻ Sync all configured databases"}</button><p className="muted tiny">Mapped records use Notion as the source of truth. New local records are pushed to Notion.</p></div><div className="panel"><div className="eyebrow">VERSION 0.5.0</div><h2>What's included</h2><div className="stack small"><span>✓ Core CRUD + persistent storage</span><span>✓ Project detail workspaces</span><span>✓ Kanban task board + filters</span><span>✓ Task dependencies + document links</span><span>✓ Research, decisions and milestones</span><span>✓ Notion REST sync for six databases</span><span>✓ Workspace sign-in and roles</span><span>○ LLM/RAG — next</span></div></div></div>;
   if(page==="activity")return <div className="panel">{rows.length?<div className="stack">{rows.map(r=><div key={r.id} className="rowbetween" style={{padding:"10px 0",borderBottom:"1px solid var(--line)"}}><div><div>{r.summary}</div><div className="muted small">{r.entity_type} · {r.action}</div></div><span className="muted small">{safeDate(r.created_at)}</span></div>)}</div>:<div className="empty">No activity yet.</div>}</div>;
   if(page==="tasks"&&!projects.length)return <div className="panel empty"><h2>Create a project first</h2><p>Tasks belong to projects.</p><button className="btn primary" onClick={()=>setModal({module:"projects"})}>＋ Create project</button></div>;
   if(page==="tasks"){
    const filtered=rows.filter(r=>(taskStatusFilter==="All"||r.status===taskStatusFilter)&&(taskPriorityFilter==="All"||r.priority===taskPriorityFilter)&&(!taskQuery||String(r.title||"").toLowerCase().includes(taskQuery.toLowerCase())));
    const statuses=["Backlog","Todo","In Progress","Blocked","Review","Done"];
    return <><div className="filterbar"><input className="filterinput" value={taskQuery} onChange={e=>setTaskQuery(e.target.value)} placeholder="Find a task…"/><select className="filterselect" value={taskStatusFilter} onChange={e=>setTaskStatusFilter(e.target.value)}><option>All</option>{statuses.map(x=><option key={x}>{x}</option>)}</select><select className="filterselect" value={taskPriorityFilter} onChange={e=>setTaskPriorityFilter(e.target.value)}><option>All</option>{["P0","P1","P2","P3"].map(x=><option key={x}>{x}</option>)}</select><span className="muted small">{filtered.length} tasks</span></div><div className="kanban">{statuses.map(status=><div className="kanban-col" key={status}><div className="kanban-title"><span>{status}</span><span className="countpill">{filtered.filter(t=>t.status===status).length}</span></div>{filtered.filter(t=>t.status===status).map(t=><article className="taskcard" key={t.id}><button className="tasktitle" onClick={()=>setModal({module:"tasks",row:t})}>{t.title}</button><div className="muted tiny">{projectName(t.project_id)}</div><div className="rowbetween"><span className={`tag ${priorityClass(t.priority)}`}>{t.priority}</span><span className="muted tiny">{safeDate(t.due_date)}</span></div>{t.depends_on&&<div className="tiny muted">↳ Has dependencies</div>}<div className="taskactions"><button className="textbtn" onClick={()=>setModal({module:"tasks",row:t})}>Edit</button>{status!=="Done"&&<button className="textbtn" onClick={async()=>{const next=status==="Backlog"?"Todo":status==="Todo"?"In Progress":status==="In Progress"?"Review":status==="Review"?"Done":"Todo";await mutate("tasks",{status:next},t.id)}}>Move →</button>}<button className="textbtn dangertext" onClick={()=>remove("tasks",t)}>Delete</button></div></article>)}<button className="addtask" onClick={()=>setModal({module:"tasks",row:{status,project_id:""}})}>＋ Add task</button></div>)}</div></>;
   }
   const module=configs[page];
   if(!module)return null;
   const isProject=page==="projects";
   if(!rows.length)return <div className="panel"><div className="empty"><div style={{fontSize:24,marginBottom:8}}>◇</div><div>No {module.endpoint} yet</div><p className="small">Create the first {module.title.toLowerCase()} record to start building your workspace.</p><button className="btn primary" onClick={openCreate}>＋ Create {module.title}</button></div></div>;
   if(isProject)return <><div className="filterbar"><input className="filterinput" value={taskQuery} onChange={e=>setTaskQuery(e.target.value)} placeholder="Find a project…"/><select className="filterselect" value={taskStatusFilter} onChange={e=>setTaskStatusFilter(e.target.value)}><option value="All">All statuses</option>{["active","planning","blocked","paused","completed"].map(x=><option key={x} value={x}>{humanStatus(x)}</option>)}</select><span className="muted small">{rows.filter(p=>(taskStatusFilter==="All"||p.status===taskStatusFilter)&&(!taskQuery||String(p.name).toLowerCase().includes(taskQuery.toLowerCase()))).length} projects</span></div><div className="projectgrid">{rows.filter(p=>(taskStatusFilter==="All"||p.status===taskStatusFilter)&&(!taskQuery||String(p.name).toLowerCase().includes(taskQuery.toLowerCase()))).map(p=><ProjectCard key={p.id} p={p} onOpen={()=>openProject(p.id)} />)}</div></>;
   return <div className="tablewrap"><table className="table"><thead><tr><th>Name</th><th>Project</th><th>Status / Type</th><th>Priority / Date</th><th>Actions</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><div style={{fontWeight:700}}>{recordTitle(r)}</div><div className="muted" style={{marginTop:4,maxWidth:360}}>{(r.description||r.summary||r.rationale||r.context||"").slice(0,110)}</div></td><td>{projectName(r.project_id)}</td><td><span className="tag">{humanStatus(r.status||r.kind||"Saved")}</span></td><td>{r.priority?<span className={`tag ${priorityClass(r.priority)}`}>{r.priority}</span>:safeDate(r.due_date||r.created_at)}</td><td><button className="btn" onClick={()=>setModal({module:page,row:r})}>Edit</button><button className="btn ghost" onClick={()=>remove(page,r)}>Delete</button></td></tr>)}</tbody></table></div>;
 }
 return <div className="app">
  <aside className="sidebar">
   <div className="brand"><div className="brandmark">HQ</div><div><div className="brandname">Project HQ</div><div className="muted" style={{fontSize:10}}>OPERATING SYSTEM</div></div></div>
   <div className="workspace">⌘ &nbsp; {workspace?.name || "Personal Workspace"}<br/><span style={{color:"var(--text)",display:"inline-block",marginTop:6}}>All projects ▾</span></div>
   {["WORKSPACE","KNOWLEDGE","INTELLIGENCE","SYSTEM"].map(group=><div className="navgroup" key={group}><div className="navlabel">{group}</div>{nav.filter(n=>n.group===group).map(n=><button key={n.key} className={`navitem ${page===n.key?"active":""}`} onClick={()=>{setPage(n.key);setSearchResults(null);setTaskStatusFilter("All");setTaskPriorityFilter("All");setTaskQuery("");if(n.key==="projects"){setSelectedProjectId("");setWorkspaceData(null)}}}><span style={{width:16,textAlign:"center"}}>{n.icon}</span>{n.label}</button>)}</div>)}
   <div className="sidebarfoot"><div className="rowbetween"><span>Project HQ</span><span className="tag good">v0.5.0</span></div><div style={{marginTop:7}}>Project workspaces · Notion sync</div></div>
  </aside>
  <main className="main">
   <header className="topbar">
    <form className="searchbox" onSubmit={runSearch}><span>⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search projects, tasks, ideas, research…"/><button className="btn" type="submit">Search</button></form>
    <div className="topactions"><button className="btn ghost hide-mobile" onClick={()=>setPage("ai")}>✧ Ask AI</button><button className="btn primary" onClick={()=>{if(configs[page])openCreate();else{setModal({module:"projects"})}}}>＋ Create</button></div>
   </header>
   <div className="content">
    {searchResults?<><div className="pagehead"><div><div className="eyebrow">GLOBAL SEARCH</div><h1>Results for “{query}”</h1><div className="subtitle">{groupedSearch.length} result(s)</div></div><button className="btn" onClick={()=>setSearchResults(null)}>Close results</button></div>{groupedSearch.length?<div className="tablewrap"><table className="table"><thead><tr><th>Result</th><th>Type</th><th>Project</th></tr></thead><tbody>{groupedSearch.map((r,i)=><tr key={`${r.entity_type}-${r.id}-${i}`}><td>{r.display_title}</td><td><span className="tag">{r.entity_type}</span></td><td>{projectName(r.project_id)}</td></tr>)}</tbody></table></div>:<div className="empty">No matching records.</div>}</>:<>
      <div className="pagehead"><div><div className="eyebrow">{activeNav?.group||"WORKSPACE"} / PROJECT HQ</div><h1>{titles[page]}</h1><div className="subtitle">{page==="dashboard"?"Your work, knowledge and priorities in one place.":page==="projects"?"A connected view of every project in your portfolio.":page==="ai"?"A project-aware assistant grounded in your current records.":"Manage and connect your project knowledge."}</div></div>{configs[page]&&<button className="btn primary" onClick={openCreate}>＋ New {configs[page].title}</button>}</div>
      {notice&&<div className="notice" style={{marginBottom:14}}>{notice}</div>}{error&&<div className="notice" style={{marginBottom:14}}>{error}</div>}
      {loading?<div className="loading">Loading your workspace…</div>:renderModule()}
    </>}
   </div>
  </main>
  {modal&&<RecordModal module={modal.module} row={modal.row} projects={projects} tasks={allTasks} onClose={()=>setModal(null)} onSave={async(data)=>{await mutate(modal.module,data,modal.row?.id)}}/>}
 </div>;
}

function ProjectWorkspace({data,tab,setTab,onBack,onEdit,onDelete,onCreateTask,onEditTask,onEditResearch,onEditDecision,onEditMilestone}:{data:AnyRow;tab:string;setTab:(x:string)=>void;onBack:()=>void;onEdit:()=>void;onDelete:()=>void;onCreateTask:()=>void;onEditTask:(r:AnyRow)=>void;onEditResearch:(r:AnyRow)=>void;onEditDecision:(r:AnyRow)=>void;onEditMilestone:(r:AnyRow)=>void}){
 const p=data.project; const tasks=data.tasks||[]; const open=tasks.filter((t:AnyRow)=>!['Done','Completed'].includes(t.status)).length; const tabs=['Overview','Tasks','Research','Decisions','Milestones'];
 return <div className="workspace-page"><button className="textbtn backbtn" onClick={onBack}>← All projects</button><div className="workspace-hero"><div className="project-symbol">{String(p.name||'P').slice(0,1).toUpperCase()}</div><div className="workspace-hero-copy"><div className="eyebrow">PROJECT WORKSPACE · {p.area||'GENERAL'}</div><h2>{p.name}</h2><p>{p.description||'Add a description to clarify the goal of this project.'}</p><div className="pillrow"><span className={`tag ${p.status==='blocked'?'bad':p.status==='active'?'good':''}`}>{humanStatus(p.status)}</span><span className="tag">{p.priority}</span>{p.target_date&&<span className="tag">Target · {safeDate(p.target_date)}</span>}</div></div><div><button className="btn" onClick={onEdit}>Edit project</button> <button className="btn" onClick={onDelete}>Delete project</button></div></div><div className="workspace-stats"><div className="mini-stat"><span className="muted tiny">PROGRESS</span><strong>{p.progress||0}%</strong><div className="progress"><div style={{width:`${Math.min(100,Math.max(0,p.progress||0))}%`}}/></div></div><div className="mini-stat"><span className="muted tiny">OPEN TASKS</span><strong>{open}</strong><span className="tiny muted">of {tasks.length} total</span></div><div className="mini-stat"><span className="muted tiny">RESEARCH</span><strong>{(data.research||[]).length}</strong><span className="tiny muted">saved sources</span></div><div className="mini-stat"><span className="muted tiny">MILESTONES</span><strong>{(data.milestones||[]).length}</strong><span className="tiny muted">planned checkpoints</span></div></div><div className="workspace-tabs">{tabs.map(t=><button key={t} className={`workspace-tab ${tab===t?'selected':''}`} onClick={()=>setTab(t)}>{t}{t==='Tasks'&&<span>{tasks.length}</span>}</button>)}</div>
 {tab==='Overview'&&<div className="grid3 workspace-section"><div className="panel"><div className="eyebrow">NEXT ACTION</div><h3>{p.next_action||'Choose the next concrete action'}</h3><p className="muted small">Keep the next action specific and small enough to execute.</p><button className="btn" onClick={onEdit}>Update project →</button></div><div className="panel"><div className="eyebrow">TASK SNAPSHOT</div><h3>{open} tasks remain</h3><p className="muted small">{tasks.filter((t:AnyRow)=>t.status==='Blocked').length} blocked · {tasks.filter((t:AnyRow)=>t.status==='Done').length} complete</p><button className="btn" onClick={()=>setTab('Tasks')}>Open task board →</button></div><div className="panel"><div className="eyebrow">PROJECT DOCUMENTS</div><h3>{p.documents_url?'Documents linked':'No document link yet'}</h3><p className="muted small">Add a Drive folder, Notion page, specification or project brief URL.</p>{p.documents_url&&<a className="btn inlinebtn" href={p.documents_url} target="_blank" rel="noreferrer">Open documents ↗</a>}</div><div className="panel wide-panel"><div className="sectionhead"><h3>Upcoming milestones</h3><button className="textbtn" onClick={()=>setTab('Milestones')}>View all →</button></div>{(data.milestones||[]).slice(0,4).map((m:AnyRow)=><div className="listline" key={m.id}><div><strong>{m.title}</strong><div className="tiny muted">{m.description}</div></div><span className="tag">{m.due_date?safeDate(m.due_date):m.status}</span></div>)}{!(data.milestones||[]).length&&<p className="muted small">Add milestones to make progress visible.</p>}</div></div>}
 {tab==='Tasks'&&<div className="panel"><div className="sectionhead"><div><h3>Project tasks</h3><p className="muted small">Dependencies are stored as comma-separated task IDs.</p></div><button className="btn primary" onClick={onCreateTask}>＋ Add task</button></div>{tasks.length?<div className="tablewrap"><table className="table"><thead><tr><th>Task</th><th>Status</th><th>Priority</th><th>Due</th><th>Dependencies</th><th></th></tr></thead><tbody>{tasks.map((t:AnyRow)=><tr key={t.id}><td><strong>{t.title}</strong><div className="tiny muted">{t.assignee||'Unassigned'} {t.document_url&&' · Document linked'}</div></td><td><span className="tag">{t.status}</span></td><td><span className={`tag ${priorityClass(t.priority)}`}>{t.priority}</span></td><td>{safeDate(t.due_date)}</td><td className="tiny">{t.dependency_titles?.join(', ')||'—'}{t.depends_on&&!t.dependencies_valid&&<span className="tag warn">Check dependency IDs</span>}</td><td><button className="btn" onClick={()=>onEditTask(t)}>Edit</button></td></tr>)}</tbody></table></div>:<div className="empty">No tasks yet. Add the first concrete action.</div>}</div>}
 {tab==='Research'&&<div className="panel"><div className="sectionhead"><h3>Research library</h3><span className="tag">{(data.research||[]).length} sources</span></div>{(data.research||[]).map((r:AnyRow)=><div className="listline" key={r.id}><div><strong>{r.title}</strong><p className="muted small">{r.summary}</p>{r.url&&<a className="textlink" href={r.url} target="_blank" rel="noreferrer">Open source ↗</a>}</div><button className="btn" onClick={()=>onEditResearch(r)}>Edit</button></div>)}{!(data.research||[]).length&&<div className="empty">Research items for this project will appear here.</div>}</div>}
 {tab==='Decisions'&&<div className="panel"><div className="sectionhead"><h3>Decision log</h3><span className="tag">{(data.decisions||[]).length} decisions</span></div>{(data.decisions||[]).map((d:AnyRow)=><div className="decision-card" key={d.id}><strong>{d.title}</strong><p className="muted small">{d.context}</p><div className="decision-choice"><span className="tiny muted">CHOSEN OPTION</span><div>{d.chosen_option||'Not recorded'}</div></div><p className="small">{d.rationale}</p><button className="btn" onClick={()=>onEditDecision(d)}>Edit decision</button></div>)}{!(data.decisions||[]).length&&<div className="empty">Document important choices so future contributors understand why.</div>}</div>}
 {tab==='Milestones'&&<div className="panel"><div className="sectionhead"><h3>Milestone timeline</h3><span className="tag">{(data.milestones||[]).length} milestones</span></div>{(data.milestones||[]).map((m:AnyRow)=><div className="listline" key={m.id}><div><strong>{m.title}</strong><div className="muted small">{m.description}</div></div><div className="pillrow"><span className="tag">{m.status}</span><span className="tag">{safeDate(m.due_date)}</span><button className="btn" onClick={()=>onEditMilestone(m)}>Edit</button></div></div>)}{!(data.milestones||[]).length&&<div className="empty">Create milestones to define meaningful checkpoints.</div>}</div>}
 </div>
}

function Metric({label,value,note}:{label:string;value:any;note:string}){return <div className="metric"><div className="metriclabel">{label}</div><div className="metricvalue">{value??0}</div><div className="metricnote">{note}</div></div>}
function ProjectCard({p,onOpen,onEdit}:{p:AnyRow;onOpen:()=>void;onEdit?:()=>void}){
 return <article className="projectcard"><div className="projecttop"><div><div className="projectname">{p.name}</div><div className="muted small" style={{marginTop:5}}>{p.area||"General"}</div></div><span className={`tag ${p.status==="blocked"?"bad":p.status==="active"?"good":" "}`}>{humanStatus(p.status)}</span></div><div className="muted small">{p.description}</div><div><div className="rowbetween small" style={{marginBottom:7}}><span className="muted">Progress</span><span>{p.progress}%</span></div><div className="progress"><div style={{width:`${Math.min(100,Math.max(0,p.progress||0))}%`}}/></div></div><div className="nextaction"><div className="muted" style={{fontSize:10,letterSpacing:".08em"}}>NEXT ACTION</div><div className="small" style={{marginTop:5}}>{p.next_action||"Define next action"}</div></div><div className="rowbetween"><span className="tag">{p.priority}</span><button className="btn" onClick={onOpen}>Open workspace →</button></div></article>
}
function RecordModal({module,row,projects,tasks,onClose,onSave}:{module:string;row?:AnyRow;projects:AnyRow[];tasks:AnyRow[];onClose:()=>void;onSave:(d:AnyRow)=>Promise<void>}){
 const cfg=configs[module];const [values,setValues]=useState<AnyRow>(()=>{const defaults:AnyRow={};cfg.fields.forEach(f=>{defaults[f.name]=row?.[f.name]??(f.type==="number"?(f.name==="progress"?0:5):(f.type==="select"?f.options?.[0]||"": ""))});return defaults});
 const [saving,setSaving]=useState(false);const [err,setErr]=useState("");
 async function submit(e:FormEvent){e.preventDefault();setSaving(true);setErr("");try{const payload:AnyRow={...values};cfg.fields.forEach(f=>{if(f.type==="number"&&payload[f.name]!==""&&payload[f.name]!==undefined)payload[f.name]=Number(payload[f.name])});await onSave(payload)}catch(e:any){setErr(e.message||"Could not save")}finally{setSaving(false)}}
 return <div className="overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="modal" role="dialog" aria-modal="true" aria-label={`${row?.id?"Edit":"Create"} ${cfg.title}`}><div className="modalhead"><div><div className="eyebrow">{row?.id?"UPDATE RECORD":"QUICK CREATE"}</div><h2>{row?.id?`Edit ${cfg.title}`:`New ${cfg.title}`}</h2></div><button className="btn" onClick={onClose} type="button">✕</button></div><form onSubmit={submit}><div className="formgrid">{cfg.fields.map(f=><label key={f.name} className={`field ${f.full?"full":""}`}>{f.label}{f.type==="textarea"?<textarea required={f.required} value={values[f.name]??""} onChange={e=>setValues(v=>({...v,[f.name]:e.target.value}))}/>:f.type==="select"?<select value={values[f.name]??""} onChange={e=>setValues(v=>({...v,[f.name]:e.target.value}))}>{(f.options||[]).map(o=><option key={o} value={o}>{o}</option>)}</select>:f.type==="project"?<select required={f.required} value={values[f.name]??""} onChange={e=>setValues(v=>({...v,[f.name]:e.target.value,depends_on:f.name==="project_id"?"":v.depends_on}))}><option value="">Unassigned</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>:f.type==="dependencies"?<select multiple value={String(values[f.name]||"").split(",").filter(Boolean)} onChange={e=>setValues(v=>({...v,[f.name]:Array.from(e.target.selectedOptions).map(o=>o.value).join(",")}))}>{tasks.filter(t=>t.id!==row?.id&&(!values.project_id||t.project_id===values.project_id)).map(t=><option key={t.id} value={t.id}>{t.title} · {t.status}</option>)}</select>:<input required={f.required} type={f.type==="number"?"number":f.type==="date"?"date":f.type==="url"?"url":"text"} min={f.type==="number"?(f.name==="progress"?0:1):undefined} max={f.type==="number"?(f.name==="progress"?100:10):undefined} value={values[f.name]??""} onChange={e=>setValues(v=>({...v,[f.name]:e.target.value}))}/>}</label>)}</div>{err&&<p className="error">{err}</p>}<div className="rowbetween" style={{marginTop:20}}><span className="muted small">Changes save to the local API database.</span><div style={{display:"flex",gap:8}}><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={saving}>{saving?"Saving…":"Save record"}</button></div></div></form></section></div>
}
