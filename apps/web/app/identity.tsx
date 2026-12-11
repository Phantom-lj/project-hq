"use client";

import { ReactNode, useEffect, useState } from "react";
import { WorkspacePicker, type Workspace } from "./workspaces";

type Session =
  | { mode: "legacy" }
  | { mode: "keycloak"; identity: { email: string; account_id: string } | null };

export function IdentityGate({ api, renderDashboard, requestedWorkspace, onWorkspaceChange }: {
  api: string;
  renderDashboard: (workspace?: Workspace, controls?: ReactNode, members?: ReactNode) => ReactNode;
  requestedWorkspace: string | null;
  onWorkspaceChange: (id: string, replace?: boolean) => void;
}) {
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${api}/api/auth/session`, {
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Identity status unavailable");
        const result = await response.json();
        if (result.mode !== "legacy" && result.mode !== "keycloak") {
          throw new Error("Unknown identity mode");
        }
        setSession(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [api]);

  if (session?.mode === "legacy") return renderDashboard();
  if (session?.mode === "keycloak" && session.identity) {
    return <WorkspacePicker key={session.identity.account_id} api={api} account={session.identity}
      requestedWorkspace={requestedWorkspace} onWorkspaceChange={onWorkspaceChange} renderDashboard={renderDashboard} />;
  }

  const signInFailed = session?.mode === "keycloak"
    && new URLSearchParams(window.location.search).get("signin") === "failed";

  return (
    <main className="identity-screen">
      <section className="panel identity-panel">
        <h1>Project HQ</h1>
        {error ? (
          <p role="alert">Could not check sign-in status. Check that the local API is running and reload.</p>
        ) : !session ? (
          <p role="status">Checking sign-in status…</p>
        ) : (
          <>
            {signInFailed && <p role="alert">Sign-in could not be completed. Try again.</p>}
            <p>Sign in to open your Project HQ workspaces.</p>
            <a className="btn primary" href={`${api}/api/auth/login`}>Continue to sign in</a>
          </>
        )}
      </section>
    </main>
  );
}
