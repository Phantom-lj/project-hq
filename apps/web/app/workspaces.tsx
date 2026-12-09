"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";

export type Workspace = { id: string; name: string; role: "owner" | "editor" | "viewer" };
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
  api, account, renderDashboard,
}: {
  api: string;
  account: Account;
  renderDashboard: (workspace: Workspace) => ReactNode;
}) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = workspaces.find((workspace) => workspace.id === selectedId);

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
      if (current) setWorkspaces(result.items);
    }).catch((exception: Error) => {
      if (current) setError(exception.message);
    });
    return () => { current = false; };
  }, [api]);

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const workspace = await workspaceRequest(api, "", jsonRequest("POST", { name }));
      setWorkspaces((items) => [...items, workspace]);
      setSelectedId(workspace.id);
      setName("");
    } catch (exception) {
      setError((exception as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="workspace-controls panel" aria-label="Workspace controls">
        <div>
          <label htmlFor="workspace-choice">Workspace</label>
          <select id="workspace-choice" value={active?.id ?? ""} onChange={(event) => setSelectedId(event.target.value)}>
            <option value="">Select a workspace</option>
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>{workspace.name} ({workspace.role})</option>
            ))}
          </select>
          <button className="btn" onClick={refreshWorkspaces}>Refresh workspaces</button>
        </div>
        <form onSubmit={createWorkspace}>
          <label htmlFor="new-workspace">New workspace</label>
          <input id="new-workspace" value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required />
          <button className="btn primary" disabled={busy || !name.trim()}>Create workspace</button>
        </form>
        <details>
          <summary>Account</summary>
          <p>{account.email}</p>
          <p>Share your account ID with a workspace owner to join.</p>
          <code>{account.account_id}</code>
          <form action={`${api}/api/auth/logout`} method="post">
            <button className="btn" type="submit">Sign out</button>
          </form>
        </details>
        {error && <p role="alert">{error}</p>}
      </section>
      {active?.role === "owner" && <MemberManager api={api} workspace={active} key={active.id} />}
      {active && renderDashboard(active)}
    </>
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
