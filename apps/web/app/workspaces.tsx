"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import { OnboardingFrame } from "./onboarding";
import { WorkspaceIcon } from "./workspace-ui";

export type Workspace = { id: string; name: string; role: "owner" | "editor" | "viewer"; is_demo?: boolean };
export type WorkspaceStart = "blank" | "ai" | "templates";
export type WorkspaceChrome = { switcher: ReactNode; account: ReactNode; error?: string; email: string; accountId: string };
type Account = { account_id: string; email: string };
type Member = { account_id: string; role: Workspace["role"] };

async function workspaceRequest(api: string, path: string, init?: RequestInit) {
  const response = await fetch(`${api}/api/workspaces${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error("Your session ended. Reload to sign in.");
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail : "The workspace request failed.");
  }
  return response.status === 204 ? null : response.json();
}

function jsonRequest(method: string, data: object): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}

export function WorkspacePicker({
  api, account, renderDashboard, requestedWorkspace, onWorkspaceChange,
}: {
  api: string;
  account: Account;
  requestedWorkspace: string | null;
  onWorkspaceChange: (id: string, replace?: boolean) => void;
  renderDashboard: (workspace: Workspace, controls: WorkspaceChrome, members?: ReactNode, start?: WorkspaceStart) => ReactNode;
}) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [onboarding, setOnboarding] = useState<{ id: string; start?: WorkspaceStart }>();
  const active = workspaces?.find((workspace) => workspace.id === requestedWorkspace);
  const soleWorkspace = requestedWorkspace === null && workspaces?.length === 1 ? workspaces[0].id : null;
  const inaccessible = Boolean(workspaces && requestedWorkspace && !active);

  async function refreshWorkspaces() {
    setError("");
    try {
      const result = await workspaceRequest(api, "");
      setWorkspaces(result.items);
    } catch (exception) {
      setError((exception as Error).message);
    }
  }

  useEffect(() => {
    let current = true;
    workspaceRequest(api, "").then((result) => {
      if (!current) return;
      setWorkspaces(result.items);
    }).catch((exception: Error) => {
      if (current) setError(exception.message);
    });
    return () => { current = false; };
  }, [api]);

  useEffect(() => {
    if (soleWorkspace) onWorkspaceChange(soleWorkspace, true);
    if (inaccessible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Surface the server result before returning to workspace selection.
      setError("The requested workspace is unavailable. Choose a workspace you can access.");
      onWorkspaceChange("", true);
    }
  }, [inaccessible, onWorkspaceChange, soleWorkspace]);

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const workspace = await workspaceRequest(api, "", jsonRequest("POST", { name }));
      if (workspaces?.length === 0) setOnboarding({ id: workspace.id });
      setWorkspaces((items) => [...(items ?? []), workspace]);
      onWorkspaceChange(workspace.id);
      setName("");
    } catch (exception) {
      setError((exception as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function openDemo() {
    const existing = workspaces?.find((item) => item.is_demo);
    if (existing) {
      setOnboarding(undefined);
      onWorkspaceChange(existing.id);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const workspace: Workspace = await workspaceRequest(api, "/demo", { method: "POST" });
      setOnboarding(undefined);
      setWorkspaces((items) => [...(items ?? []).filter((item) => item.id !== workspace.id), workspace]);
      onWorkspaceChange(workspace.id);
    } catch (exception) {
      setError((exception as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const demoButton = <button className="btn" type="button" onClick={openDemo} disabled={busy}>
    {workspaces?.some((item) => item.is_demo) ? "Open demo workspace" : "Try sample workspace"}
  </button>;

  const signOut = <form action={`${api}/api/auth/logout`} method="post">
    <button className="hq-onboarding-link" type="submit">Sign out</button>
  </form>;
  const onboardingError = error && <p className="hq-onboarding-error" role="alert">{error}</p>;
  const currentOnboarding = active && onboarding?.id === active.id ? onboarding : undefined;

  if (active && currentOnboarding && !currentOnboarding.start) {
    return <OnboardingFrame title="Your workspace is ready." description={`Choose how to start working in ${active.name}.`}>
      {onboardingError}
      <div className="hq-onboarding-actions">
        <button className="hq-onboarding-button" data-primary onClick={() => setOnboarding({ id: active.id, start: "blank" })}>
          Start a blank project
        </button>
        <button className="hq-onboarding-button" onClick={() => setOnboarding({ id: active.id, start: "ai" })}>
          Plan a project with AI
        </button>
        <button className="hq-onboarding-button" onClick={() => setOnboarding({ id: active.id, start: "templates" })}>
          Use a project template
        </button>
        <button className="hq-onboarding-button" onClick={openDemo} disabled={busy}>
          {busy ? "Opening sample workspace…" : "Explore the sample workspace"}
        </button>
      </div>
      <div className="hq-onboarding-foot">
        <button className="hq-onboarding-link" onClick={() => setOnboarding(undefined)} disabled={busy}>Continue to workspace</button>
        {signOut}
      </div>
    </OnboardingFrame>;
  }

  if (workspaces?.length === 0) {
    return <OnboardingFrame title="Welcome to Project HQ." description="Create a workspace to organize your first project.">
      {onboardingError}
      <form className="hq-onboarding-form" onSubmit={createWorkspace}>
        <label htmlFor="new-workspace">Workspace name
          <input id="new-workspace" value={name} onChange={(event) => setName(event.target.value)} maxLength={160}
            placeholder="For example, Studio projects" required />
        </label>
        <button className="hq-onboarding-button" data-primary disabled={busy || !name.trim()}>
          {busy ? "Opening workspace…" : "Create workspace"}
        </button>
      </form>
      <div className="hq-onboarding-foot">
        <button className="hq-onboarding-link" type="button" onClick={openDemo} disabled={busy}>Explore the sample workspace</button>
        {signOut}
      </div>
      <details className="hq-onboarding-join">
        <summary>Joining an existing workspace?</summary>
        <p>Share your account ID with the workspace owner, then refresh your list.</p>
        <code>{account.account_id}</code>
        <button className="hq-onboarding-link" type="button" onClick={refreshWorkspaces}>Refresh workspaces</button>
      </details>
    </OnboardingFrame>;
  }

  const switcher = (
        <div className="ws-workspace-selection">
          <label htmlFor="workspace-choice">Workspace</label>
          <select id="workspace-choice" value={active?.id ?? ""} title={active?.name} onChange={(event) => {
            setError("");
            onWorkspaceChange(event.target.value);
          }}>
            <option value="">Select a workspace</option>
            {workspaces?.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
            ))}
          </select>
        </div>
  );
  const accountMenu = (
        <details className="account-menu" onKeyDown={(event) => {
          if (event.key === "Escape" && event.currentTarget.open) {
            event.preventDefault();
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}>
          <summary aria-label="Account"><WorkspaceIcon name="user" /><span>Account</span></summary>
          <div className="panel account-popover">
            <p>{account.email}</p>
            <p className="muted small">Share your account ID with a workspace owner to join.</p>
            <code>{account.account_id}</code>
            {active && <a className="btn" href={`?workspace=${encodeURIComponent(active.id)}&view=account`}>Account settings</a>}
            <button className="btn" onClick={refreshWorkspaces}>Refresh workspaces</button>
            {active && <form onSubmit={createWorkspace}>
              <label htmlFor="new-workspace">New workspace</label>
              <input id="new-workspace" value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required />
              <button className="btn primary" disabled={busy || !name.trim()}>Create workspace</button>
            </form>}
            {active && !active.is_demo && demoButton}
            <form action={`${api}/api/auth/logout`} method="post">
              <button className="btn" type="submit">Sign out</button>
            </form>
          </div>
        </details>
  );
  if (active) return renderDashboard(active, { switcher, account: accountMenu, error, email: account.email, accountId: account.account_id }, active.role === "owner" && !active.is_demo
    ? <MemberManager api={api} workspace={active} key={active.id} /> : undefined, currentOnboarding?.start);
  if ((!workspaces && !error) || soleWorkspace) {
    return <OnboardingFrame title="Opening your workspaces…" description="One moment while we load your workspace list.">
      <span role="status" className="hq-onboarding-sr">Loading workspaces</span>
    </OnboardingFrame>;
  }
  if (!workspaces) {
    return <OnboardingFrame title="Could not open your workspaces." description="Check your connection or return to the homepage to sign in again.">
      {onboardingError}
      <div className="hq-onboarding-foot">
        <button className="hq-onboarding-link" onClick={refreshWorkspaces}>Try again</button>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Restart the identity gate after a failed request. */}
        <a className="hq-onboarding-link" href="/">Back to homepage</a>
      </div>
    </OnboardingFrame>;
  }

  return (
    <main className="identity-screen">
      <section className="panel identity-panel">
        <h1>Choose a workspace</h1>
        <section className="workspace-controls" aria-label="Workspace controls">
          {switcher}{accountMenu}
          {error && <p className="error" role="alert">{error}</p>}
        </section>
        <form className="stack" onSubmit={createWorkspace}>
          <label className="field" htmlFor="new-workspace">New workspace
            <input id="new-workspace" value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required />
          </label>
          <button className="btn primary" disabled={busy || !name.trim()}>Create workspace</button>
        </form>
        {demoButton}
      </section>
    </main>
  );
}

function MemberManager({ api, workspace }: { api: string; workspace: Workspace }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [accountId, setAccountId] = useState("");
  const [role, setRole] = useState<Member["role"]>("viewer");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const membersPath = `/${workspace.id}/members`;

  useEffect(() => {
    let current = true;
    workspaceRequest(api, membersPath).then((result) => {
      if (current) setMembers(result.items);
    }).catch((exception: Error) => {
      if (current) setError(exception.message);
    });
    return () => { current = false; };
  }, [api, membersPath]);

  async function update(path: string, init: RequestInit) {
    setBusy(true);
    setError("");
    try {
      await workspaceRequest(api, membersPath + path, init);
      const result = await workspaceRequest(api, membersPath);
      setMembers(result.items);
      return true;
    } catch (exception) {
      setError((exception as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await update("", jsonRequest("POST", { account_id: accountId.trim(), role }))) {
      setAccountId("");
    }
  }

  return (
    <details className="workspace-members panel">
      <summary>Manage members</summary>
      <form className="workspace-member-row" onSubmit={addMember}>
        <label htmlFor="member-account">Account ID</label>
        <input id="member-account" value={accountId} onChange={(event) => setAccountId(event.target.value)} maxLength={36} required />
        <label htmlFor="member-role">Role</label>
        <select id="member-role" value={role} onChange={(event) => setRole(event.target.value as Member["role"])}>
          <option value="viewer">Viewer</option>
          <option value="editor">Editor</option>
        </select>
        <button className="btn primary" disabled={busy}>Add member</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <ul>
        {members.map((member) => (
          <li className="workspace-member-row" key={member.account_id}>
            <code>{member.account_id}</code>
            {member.role === "owner" ? <span>Owner</span> : (
              <>
                <select aria-label={`Role for ${member.account_id}`} disabled={busy} value={member.role}
                  onChange={(event) => update(`/${member.account_id}`, jsonRequest("PATCH", { role: event.target.value }))}>
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                </select>
                <button className="btn" disabled={busy} onClick={() => update(`/${member.account_id}`, { method: "DELETE" })}>Remove member</button>
              </>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
