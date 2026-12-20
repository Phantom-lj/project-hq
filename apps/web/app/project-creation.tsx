import { useState } from "react";
import { WorkspaceIcon, type WorkspaceIconName } from "./workspace-ui";

const choices: { id: "blank" | "ai" | "templates"; icon: WorkspaceIconName; label: string; title: string; description: string; action: string }[] = [
  { id:"blank", icon:"plus", label:"Blank project", title:"Start from scratch", description:"Give your project a name, then add tasks and milestones as you work.", action:"Name your project" },
  { id:"ai", icon:"ai", label:"Plan with AI", title:"Describe your idea", description:"Choose a model and describe the project. Edit or remove any proposed records before you decide what to create.", action:"Open AI planner" },
  { id:"templates", icon:"projects", label:"Use a template", title:"Choose a template", description:"Start with a software release or research project, then tailor the draft to your work.", action:"Browse templates" },
];
export type ProjectCreationMode = typeof choices[number]["id"];

export function ProjectCreation({ canPlan, onOpen }: { canPlan: boolean; onOpen: (mode: ProjectCreationMode) => void }) {
  const [mode, setMode] = useState<ProjectCreationMode>(canPlan ? "ai" : "blank");
  const choice = choices.find(item => item.id === mode) ?? choices[0];
  return <section className="ws-wizard">
    <p className="ws-kicker">New project</p>
    <h1>How would you like to start?</h1>
    <p>Choose a starting point. You can edit the plan before saving.</p>
    <div className="ws-wizard-choices" role="group" aria-label="Project starting options">
      {choices.filter(item => canPlan || item.id === "blank").map(item =>
        <button key={item.id} className="ws-card ws-choice" aria-pressed={item.id === mode} onClick={() => setMode(item.id)}>
          <WorkspaceIcon name={item.icon} /><strong>{item.label}</strong>
        </button>)}
    </div>
    <div className="ws-card ws-wizard-detail">
      <h2>{choice.title}</h2><p>{choice.description}</p>
      <button className="btn primary" onClick={() => onOpen(mode)}>{choice.action} <WorkspaceIcon name="arrow" /></button>
    </div>
  </section>;
}
