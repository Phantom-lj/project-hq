import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Project } from "./project-list";
import { taskStatuses, type Task } from "./task-board";
import { MarkdownField } from "./markdown-preview";
import { WorkspaceIcon } from "./workspace-ui";

export const configs:Record<string,{endpoint:string;title:string;fields:{name:string;label:string;type?:string;required?:boolean;full?:boolean;options?:string[]}[]}> = {
 projects:{endpoint:"projects",title:"Project",fields:[
  {name:"name",label:"Project name",required:true},{name:"area",label:"Area"},
  {name:"status",label:"Status",type:"select",options:["planning","active","blocked","paused","completed"]},
  {name:"priority",label:"Priority",type:"select",options:["P0","P1","P2","P3"]},
  {name:"progress",label:"Manual progress (legacy)",type:"number"},
  {name:"target_date",label:"Target date",type:"date"},
  {name:"documents_url",label:"Project documents URL",type:"url",full:true},
  {name:"description",label:"Description",type:"textarea",full:true},
  {name:"next_action",label:"Next action",type:"textarea",full:true}]},
 tasks:{endpoint:"tasks",title:"Task",fields:[
  {name:"title",label:"Task title",required:true},{name:"project_id",label:"Project",type:"project",required:true},
  {name:"status",label:"Status",type:"select",options:[...taskStatuses]},
  {name:"priority",label:"Priority",type:"select",options:["P0","P1","P2","P3"]},
  {name:"assignee",label:"Assignee (text)"},{name:"due_date",label:"Due date",type:"date"},
  {name:"depends_on",label:"Prerequisite tasks",type:"dependencies",full:true},{name:"document_url",label:"Task document URL",type:"url",full:true},
  {name:"description",label:"Description",type:"textarea",full:true}]},
 ideas:{endpoint:"ideas",title:"Idea",fields:[
  {name:"title",label:"Idea title",required:true},{name:"category",label:"Category"},{name:"tags",label:"Tags (comma separated)"},
  {name:"status",label:"Status",type:"select",options:["Inbox","Evaluating","Accepted","Rejected","Converted","Archived"]},
  {name:"impact",label:"Impact (1–10)",type:"number"},{name:"effort",label:"Effort (1–10)",type:"number"},
  {name:"project_id",label:"Related project",type:"project"},
  {name:"description",label:"Description",type:"textarea",full:true}]},
 research:{endpoint:"research",title:"Research item",fields:[
  {name:"title",label:"Title",required:true},{name:"kind",label:"Type",type:"select",options:["Paper","Article","Dataset","Documentation","Patent","Report","Technology"]},
  {name:"url",label:"Source URL",type:"url",full:true},{name:"project_id",label:"Related project",type:"project"},
  {name:"tags",label:"Tags (comma separated)"},{name:"summary",label:"Summary / key findings",type:"textarea",full:true}]},
 decisions:{endpoint:"decisions",title:"Decision",fields:[
  {name:"title",label:"Decision question",required:true},{name:"project_id",label:"Project",type:"project"},{name:"tags",label:"Tags (comma separated)"},
  {name:"chosen_option",label:"Chosen option",type:"textarea",full:true},{name:"context",label:"Context",type:"textarea",full:true},
  {name:"rationale",label:"Rationale",type:"textarea",full:true}]},
 milestones:{endpoint:"milestones",title:"Milestone",fields:[
  {name:"title",label:"Milestone",required:true},{name:"project_id",label:"Project",type:"project"},
  {name:"due_date",label:"Target date",type:"date"},
  {name:"status",label:"Status",type:"select",options:["Planned","In Progress","At Risk","Done"]},
  {name:"description",label:"Description",type:"textarea",full:true}]}
};

type FieldValue = string | number;
type RecordValues = Record<string, FieldValue>;

export function RecordModal({ module, row, projects, tasks, readOnly, assignToMe, renderDetails, onClose, onSave }: {
  module: string;
  row?: Record<string, unknown>;
  projects: Project[];
  tasks: Task[];
  readOnly: boolean;
  assignToMe?: boolean;
  renderDetails?: (locked: boolean, navigate: (next: () => void) => void) => ReactNode;
  onClose: () => void;
  onSave: (values: RecordValues) => Promise<void>;
}) {
  const config = configs[module];
  const dialog = useRef<HTMLDialogElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const discardAction = useRef<(() => void) | null>(null);
  const coreEditor = module === "projects" || module === "tasks";
  const knowledgeEditor = ["ideas", "research", "decisions"].includes(module);
  const quickCreate = coreEditor && !row?.id && !readOnly;
  const [initialValues] = useState<RecordValues>(() => Object.fromEntries(config.fields.map((field) => {
    const value = row?.[field.name];
    if (typeof value === "string" || typeof value === "number") return [field.name, value];
    if (field.name === "priority") return [field.name, "P2"];
    if (module === "tasks" && field.name === "status") return [field.name, "Todo"];
    const fallback = field.type === "number" ? (field.name === "progress" ? 0 : 5) : (field.options?.[0] ?? "");
    return [field.name, fallback];
  })));
  const [values, setValues] = useState(initialValues);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const primaryFields = quickCreate ? config.fields.filter((field) => field.required) : config.fields;
  const optionalFields = quickCreate ? config.fields.filter((field) => !field.required) : [];
  const title = assignToMe ? "Quick add task" : `${readOnly ? "View" : row?.id ? "Edit" : "New"} ${config.title.toLowerCase()}`;
  const dependencyIds = String(values.depends_on ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  const prerequisites = tasks.filter((task) => task.id !== row?.id && task.project_id === values.project_id);

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    if ((coreEditor || knowledgeEditor) && !readOnly) element?.querySelector<HTMLInputElement>("input[required]")?.focus();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [coreEditor, knowledgeEditor, readOnly]);

  useEffect(() => {
    if (confirmDiscard) keepButton.current?.focus();
    else if (previousFocus.current) {
      const target = previousFocus.current.isConnected
        ? previousFocus.current : dialog.current?.querySelector<HTMLElement>("input[required]");
      target?.focus();
      previousFocus.current = null;
    }
  }, [confirmDiscard]);

  function requestClose(next = onClose) {
    if (saving || confirmDiscard) return;
    const dirty = (coreEditor || knowledgeEditor) && !readOnly && Object.keys(initialValues).some((name) =>
      String(initialValues[name]) !== String(values[name]),
    );
    if (!dirty) {
      next();
      return;
    }
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    discardAction.current = next;
    setConfirmDiscard(true);
  }

  function change(name: string, value: FieldValue) {
    setValues((previous) => name === "project_id" && module === "tasks"
      ? { ...previous, project_id: value, depends_on: "" }
      : { ...previous, [name]: value });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly || saving || confirmDiscard) return;
    setSaving(true);
    setError("");
    try {
      const payload = { ...values };
      for (const field of config.fields) {
        if (field.type === "number" && payload[field.name] !== "") payload[field.name] = Number(payload[field.name]);
      }
      await onSave(payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the record.");
    } finally {
      setSaving(false);
    }
  }

  function renderField(field: typeof config.fields[number]) {
    const value = values[field.name];
    if (knowledgeEditor && field.type === "textarea") {
      return <MarkdownField key={field.name} label={field.label} value={String(value)} readOnly={readOnly}
        onChange={(text) => change(field.name, text)} />;
    }
    if (field.type === "dependencies") {
      return <fieldset key={field.name} className="field full editor-dependencies">
        <legend>{field.label}</legend>
        {prerequisites.length ? prerequisites.map((task) => (
          <label key={task.id}>
            <input type="checkbox" checked={dependencyIds.includes(task.id)} onChange={(event) => {
              const ids = event.target.checked ? [...dependencyIds, task.id] : dependencyIds.filter((id) => id !== task.id);
              change(field.name, ids.join(","));
            }} />
            {task.title} <span className="muted">· {task.status}</span>
          </label>
        )) : <p className="muted">{values.project_id ? "No other tasks in this project." : "Choose a project to see its tasks."}</p>}
      </fieldset>;
    }
    return <label key={field.name} className={`field ${field.full ? "full" : ""}`}>
      {field.label}
      {field.type === "textarea" ? <textarea required={field.required} value={value} onChange={(event) => change(field.name, event.target.value)} />
        : field.type === "select" ? <select value={value} onChange={(event) => change(field.name, event.target.value)}>
          {typeof value === "string" && !field.options?.includes(value) && <option value={value}>{value || "Not set"}</option>}
          {field.options?.map((option) => <option key={option}>{option}</option>)}
        </select>
        : field.type === "project" ? <select required={field.required} value={value} onChange={(event) => change(field.name, event.target.value)}>
          <option value="">{field.required ? "Choose a project" : "Unassigned"}</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
        : <input required={field.required} type={field.type ?? "text"} value={value}
          min={field.type === "number" ? field.name === "progress" ? 0 : 1 : undefined}
          max={field.type === "number" ? field.name === "progress" ? 100 : 10 : undefined}
          onChange={(event) => change(field.name, event.target.value)} />}
    </label>;
  }

  return (
    <dialog ref={dialog} className={`modal hq-dialog ${coreEditor || knowledgeEditor ? "hq-core-editor" : ""} ${module === "tasks" && row?.id ? "ws-task-drawer" : ""} ${knowledgeEditor ? "ws-knowledge-editor" : ""}`} aria-labelledby="record-title" onCancel={(event) => {
      event.preventDefault();
      if (confirmDiscard) setConfirmDiscard(false);
      else requestClose();
    }}>
      <header className="modalhead">
        <div className="ws-editor-title"><span className="ws-project-mark"><WorkspaceIcon name={module === "tasks" ? "tasks" : knowledgeEditor ? "book" : "projects"} /></span>
          <h2 id="record-title">{title}</h2></div>
        <button type="button" className="btn" aria-label="Close record" disabled={saving} onClick={() => requestClose()}>×</button>
      </header>
      <form className="editor-form" onSubmit={submit}>
        <div className="editor-body">
          {assignToMe && <p className="muted small">This task is assigned to you when saved.</p>}
          <fieldset className="formgrid editor-fields" disabled={saving || readOnly || confirmDiscard}>
            {primaryFields.map(renderField)}
          </fieldset>
          {optionalFields.length > 0 && <details className="editor-options"
            onInvalidCapture={(event) => { event.currentTarget.open = true; }}>
            <summary>Optional details</summary>
            <fieldset className="formgrid editor-fields" disabled={saving || confirmDiscard}>
              {optionalFields.map(renderField)}
            </fieldset>
          </details>}
          {/* eslint-disable-next-line react-hooks/refs -- The render prop passes requestClose to event handlers. */}
          {renderDetails?.(saving || confirmDiscard, requestClose)}
        </div>
        <footer>
          {error && <p className="error" role="alert">{error}</p>}
          {confirmDiscard && <p role="status">Discard your unsaved changes?</p>}
          <div className="editor-footer">
            {confirmDiscard ? <>
              <button ref={keepButton} className="btn" type="button" onClick={() => setConfirmDiscard(false)}>Keep editing</button>
              <button className="btn" type="button" onClick={() => (discardAction.current ?? onClose)()}>Discard changes</button>
            </> : <>
              <button className="btn" type="button" disabled={saving} onClick={() => requestClose()}>{readOnly ? "Close" : "Cancel"}</button>
              {!readOnly && <button className="btn primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>}
            </>}
          </div>
        </footer>
      </form>
    </dialog>
  );
}
