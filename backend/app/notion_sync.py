"""Notion REST API adapter. Notion is the sync source of truth once a page is mapped.
Configure one Notion data source per entity and share its database with the Notion integration.
Expected properties are conventional Notion property names matching the field labels below.
"""
import os, re
from datetime import datetime, timezone
import httpx
from sqlalchemy.orm import Session
from app.models import Project, Task, Idea, ResearchItem, Decision, Milestone, NotionSyncMap
from app.services import uid, as_dict, record_activity
from app.workspace_data import owned_add, owned_get, owned_select

API = "https://api.notion.com/v1"
VERSION = "2026-03-11"
CONFIG = {
 "projects": (Project, "NOTION_PROJECTS_DATA_SOURCE_ID", "name", {"name":"title","description":"rich_text","status":"select","priority":"select","progress":"number","area":"rich_text","next_action":"rich_text","target_date":"date","documents_url":"url"}),
 "tasks": (Task, "NOTION_TASKS_DATA_SOURCE_ID", "title", {"title":"title","description":"rich_text","status":"select","priority":"select","assignee":"rich_text","due_date":"date","depends_on":"rich_text","document_url":"url"}),
 "ideas": (Idea, "NOTION_IDEAS_DATA_SOURCE_ID", "title", {"title":"title","description":"rich_text","category":"rich_text","status":"select","impact":"number","effort":"number"}),
 "research": (ResearchItem, "NOTION_RESEARCH_DATA_SOURCE_ID", "title", {"title":"title","url":"url","kind":"select","summary":"rich_text","tags":"rich_text"}),
 "decisions": (Decision, "NOTION_DECISIONS_DATA_SOURCE_ID", "title", {"title":"title","context":"rich_text","chosen_option":"rich_text","rationale":"rich_text"}),
 "milestones": (Milestone, "NOTION_MILESTONES_DATA_SOURCE_ID", "title", {"title":"title","due_date":"date","status":"select","description":"rich_text"}),
}

LEGACY_ENV = {
 "NOTION_PROJECTS_DATA_SOURCE_ID":"NOTION_PROJECTS_DATABASE_ID",
 "NOTION_TASKS_DATA_SOURCE_ID":"NOTION_TASKS_DATABASE_ID",
 "NOTION_IDEAS_DATA_SOURCE_ID":"NOTION_IDEAS_DATABASE_ID",
 "NOTION_RESEARCH_DATA_SOURCE_ID":"NOTION_RESEARCH_DATABASE_ID",
 "NOTION_DECISIONS_DATA_SOURCE_ID":"NOTION_DECISIONS_DATABASE_ID",
 "NOTION_MILESTONES_DATA_SOURCE_ID":"NOTION_MILESTONES_DATABASE_ID",
}
def _configured_id(envkey):
 return os.getenv(envkey, "").strip() or os.getenv(LEGACY_ENV.get(envkey, ""), "").strip()

def status():
 token=os.getenv("NOTION_TOKEN", "").strip()
 configured={k:bool(token and _configured_id(v)) for k,(_,v,_,_) in CONFIG.items()}
 return {"configured":bool(token and any(configured.values())),"token_present":bool(token),"databases":configured,"mode":"notion-connected" if token and any(configured.values()) else "local-development","sync_policy":"Timestamp-based bidirectional sync; Notion wins reported conflicts; SQLite is the local cache/fallback","note":"Share each configured database with your Notion integration. Property names/types must match the mapping documented in NOTION_SETUP.md."}

def _headers():
 token=os.getenv("NOTION_TOKEN", "").strip()
 if not token: raise RuntimeError("NOTION_TOKEN is missing in the backend environment")
 return {"Authorization":f"Bearer {token}","Notion-Version":VERSION,"Content-Type":"application/json"}

def _prop_read(props, name, kind):
 p=props.get(name) or {}
 if kind=="title": return "".join(x.get("plain_text","") for x in p.get("title",[]))
 if kind=="rich_text": return "".join(x.get("plain_text","") for x in p.get("rich_text",[]))
 if kind=="select": return (p.get("select") or {}).get("name", "")
 if kind=="number": return p.get("number")
 if kind=="url": return p.get("url") or ""
 if kind=="date": return (p.get("date") or {}).get("start", "")
 return ""

def _make_prop(kind, value):
 value = value if value is not None else ""
 if kind=="title": return {"title":[{"text":{"content":str(value)[:2000]}}]}
 if kind=="rich_text": return {"rich_text":[{"text":{"content":str(value)[:2000]}}] if str(value) else []}
 if kind=="select": return {"select":{"name":str(value)[:100]}} if str(value) else {"select":None}
 if kind=="number":
  try: return {"number":float(value)} if value != "" else {"number":None}
  except: return {"number":None}
 if kind=="url": return {"url":str(value)} if str(value).startswith(("http://","https://")) else {"url":None}
 if kind=="date": return {"date":{"start":str(value)[:10]}} if re.match(r"^\d{4}-\d{2}-\d{2}",str(value)) else {"date":None}
 return {"rich_text":[]}

def _page_properties(obj, mapping):
 props={}
 for field,kind in mapping.items(): props["Name" if field in ("name","title") else field.replace("_"," ").title()] = _make_prop(kind,getattr(obj,field,""))
 props["Project HQ ID"]={"rich_text":[{"text":{"content":obj.id}}]}
 return props

def _title_prop(mapping):
 return "Name" if "name" in mapping else "Title" if "title" in mapping else next((k for k,v in mapping.items() if v=="title"),"Name")

def _notion_prop_name(field):
 return "Name" if field=="name" else "Title" if field=="title" else field.replace("_"," ").title()

def _fetch_all(client, data_source_id):
 out=[]; cursor=None
 while True:
  body={"page_size":100}
  if cursor: body["start_cursor"]=cursor
  r=client.post(f"{API}/data_sources/{data_source_id}/query",headers=_headers(),json=body)
  r.raise_for_status(); data=r.json(); out.extend(data.get("results",[]))
  if not data.get("has_more"): break
  cursor=data.get("next_cursor")
 return out

def _read_local_values(page, mapping):
 props=page.get("properties",{}); values={}
 for field,kind in mapping.items(): values[field]=_prop_read(props,_notion_prop_name(field),kind)
 values["_id"]=_prop_read(props,"Project HQ ID","rich_text")
 return values

def _parse_ts(value):
 if not value: return None
 try:
  dt=datetime.fromisoformat(str(value).replace("Z", "+00:00"))
  return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
 except Exception: return None

def _object_updated(obj):
 value=getattr(obj,"updated_at",None) or getattr(obj,"created_at",None)
 if not value: return None
 return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)

def sync_entity(db: Session, entity_type: str):
 if entity_type not in CONFIG: raise ValueError(f"Unsupported entity type: {entity_type}")
 model, envkey, title_field, mapping=CONFIG[entity_type]
 token=os.getenv("NOTION_TOKEN","").strip(); data_source_id=_configured_id(envkey)
 if not token or not data_source_id: raise RuntimeError(f"Configure NOTION_TOKEN and {envkey} (a Notion data-source ID) before syncing {entity_type}.")
 stats={"entity_type":entity_type,"pulled":0,"pushed":0,"pushed_updates":0,"updated":0,"conflicts":[],"errors":[]}
 with httpx.Client(timeout=30) as client:
  pages=_fetch_all(client,data_source_id)
  local=list(db.scalars(owned_select(db, model)).all())
  local_by_id={x.id:x for x in local}; local_by_title={str(getattr(x,title_field," ")).strip().casefold():x for x in local}
  mapped={m.notion_page_id:m for m in db.scalars(owned_select(db, NotionSyncMap).where(NotionSyncMap.entity_type==entity_type)).all()}
  for page in pages:
   vals=_read_local_values(page,mapping); page_id=page["id"]
   link=mapped.get(page_id)
   obj=local_by_id.get(link.local_id) if link else (local_by_id.get(vals.get("_id")) if vals.get("_id") else None)
   if not obj: obj=local_by_title.get(str(vals.get(title_field," ")).strip().casefold())
   if obj and link:
    synced_at=_parse_ts(link.synced_at.isoformat() if link.synced_at else None)
    local_at=_object_updated(obj)
    notion_at=_parse_ts(page.get("last_edited_time"))
    local_changed=bool(local_at and synced_at and local_at > synced_at)
    notion_changed=bool(notion_at and synced_at and notion_at > synced_at)
    if local_changed and not notion_changed:
     # Local-only edits are pushed to the mapped Notion page.
     properties=_page_properties(obj,mapping)
     if model is Task:
      project=owned_get(db, Project,obj.project_id)
      if project: properties["Project"]={"rich_text":[{"text":{"content":project.name}}]}
     r=client.patch(f"{API}/pages/{page_id}",headers=_headers(),json={"properties":properties})
     if r.status_code>=400:
      stats["errors"].append(f"Could not update '{getattr(obj,title_field,'record')}': {r.text[:240]}")
      continue
     link.notion_url=r.json().get("url",link.notion_url); link.synced_at=datetime.now(timezone.utc)
     stats["pushed_updates"]+=1
     continue
    if local_changed and notion_changed:
     stats["conflicts"].append(f"{getattr(obj,title_field,'record')}: both local and Notion changed; Notion values were kept")
    elif not notion_changed:
     # No changes since last sync; leave timestamps untouched.
     continue
    # If Notion changed, import its properties below. On conflicts, Notion wins.
   if obj:
    for field in mapping:
     val=vals.get(field)
     if val is not None and hasattr(obj,field): setattr(obj,field,val)
    stats["updated"]+=1
   else:
    payload={f:vals.get(f) for f in mapping if hasattr(model,f)}
    payload["id"]=vals.get("_id") or uid()
    if model is Task:
     pname=_prop_read(page.get("properties",{}),"Project","rich_text")
     projects=db.scalars(owned_select(db, Project)).all()
     matched=next((p for p in projects if p.name.casefold()==pname.casefold()),projects[0] if projects else None)
     if not matched: stats["errors"].append(f"Skipped task '{vals.get('title','')}' because no local project exists"); continue
     payload["project_id"]=matched.id
    if model is Idea: payload.setdefault("impact",5); payload.setdefault("effort",5); payload.setdefault("category","General"); payload.setdefault("status","Inbox"); payload.setdefault("project_id","")
    if model is ResearchItem: payload.setdefault("kind","Article"); payload.setdefault("project_id",""); payload.setdefault("tags","")
    if model is Decision: payload.setdefault("project_id","")
    if model is Milestone: payload.setdefault("project_id",""); payload.setdefault("status","Planned"); payload.setdefault("description","")
    if model is Project: payload.setdefault("status","planning"); payload.setdefault("priority","P2"); payload.setdefault("progress",0); payload.setdefault("area",""); payload.setdefault("next_action",""); payload.setdefault("target_date",""); payload.setdefault("documents_url","")
    if model is Task: payload.setdefault("description",""); payload.setdefault("status","Todo"); payload.setdefault("priority","P2"); payload.setdefault("assignee",""); payload.setdefault("due_date",""); payload.setdefault("depends_on",""); payload.setdefault("document_url","")
    obj=model(**payload); owned_add(db, obj); db.flush(); local_by_id[obj.id]=obj; local_by_title[str(getattr(obj,title_field,"")).strip().casefold()]=obj; stats["pulled"]+=1
   sync=link or db.scalar(owned_select(db, NotionSyncMap).where(NotionSyncMap.entity_type==entity_type,NotionSyncMap.local_id==obj.id))
   if not sync: owned_add(db, NotionSyncMap(id=uid(),entity_type=entity_type,local_id=obj.id,notion_page_id=page_id,notion_url=page.get("url",""),synced_at=datetime.now(timezone.utc)))
   else: sync.local_id=obj.id; sync.notion_page_id=page_id; sync.notion_url=page.get("url",""); sync.synced_at=datetime.now(timezone.utc)
  db.flush()
  # Push local records that do not yet have a mapped Notion page.
  mapped_ids={m.local_id for m in db.scalars(owned_select(db, NotionSyncMap).where(NotionSyncMap.entity_type==entity_type)).all()}
  for obj in db.scalars(owned_select(db, model)).all():
   if obj.id in mapped_ids: continue
   title=str(getattr(obj,title_field,"")).strip()
   if not title: continue
   properties=_page_properties(obj,mapping)
   if model is Task:
    project=owned_get(db, Project,obj.project_id)
    if project: properties["Project"]={"rich_text":[{"text":{"content":project.name}}]}
   r=client.post(f"{API}/pages",headers=_headers(),json={"parent":{"type":"data_source_id","data_source_id":data_source_id},"properties":properties})
   if r.status_code>=400:
    stats["errors"].append(f"Could not push '{title}': {r.text[:240]}"); continue
   page=r.json(); owned_add(db, NotionSyncMap(id=uid(),entity_type=entity_type,local_id=obj.id,notion_page_id=page["id"],notion_url=page.get("url",""),synced_at=datetime.now(timezone.utc))); stats["pushed"]+=1
 record_activity(db,"synced","notion",entity_type,f"Notion sync for {entity_type}: {stats['pulled']} pulled, {stats['pushed']} created, {stats['pushed_updates']} local updates pushed, {len(stats['conflicts'])} conflicts")
 db.commit()
 return stats
