"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ProjectLanding } from "./landing/project-landing";
import { OnboardingFrame } from "./onboarding";
import { WorkspacePicker, type Workspace, type WorkspaceChrome, type WorkspaceStart } from "./workspaces";

type Session =
  | { mode: "legacy" }
  | { mode: "keycloak"; identity: { email: string; account_id: string } | null };

const nextViewKey = "phq-next-view";
const destinationKeys = ["workspace", "project", "view", "tab"];

function appQuery(source: URLSearchParams) {
  const query = new URLSearchParams();
  for (const key of destinationKeys) {
    const value = source.get(key);
    if (value) query.set(key, value);
  }
  return query;
}

function rememberDestination(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const current = new URLSearchParams(window.location.search);
  const query = appQuery(current);
  try {
    if (query.size) window.sessionStorage.setItem(nextViewKey, query.toString());
    else if (current.get("signin") !== "failed") window.sessionStorage.removeItem(nextViewKey);
  } catch {
    // Sign-in can still proceed when browser storage is unavailable.
  }
}

function restoreDestination() {
  try {
    const query = appQuery(new URLSearchParams(window.sessionStorage.getItem(nextViewKey) ?? ""));
    window.sessionStorage.removeItem(nextViewKey);
    if (query.size && !window.location.search) {
      window.location.replace(`/?${query}`);
      return true;
    }
  } catch {
    // The authenticated workspace chooser still works without storage.
  }
  return false;
}

export function IdentityGate({ api, renderDashboard, requestedWorkspace, onWorkspaceChange }: {
  api: string;
  renderDashboard: (workspace?: Workspace, controls?: WorkspaceChrome, members?: ReactNode, start?: WorkspaceStart) => ReactNode;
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
        if (!controller.signal.aborted && !(result.mode === "keycloak" && result.identity && restoreDestination())) {
          setSession(result);
        }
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

  if (session?.mode === "keycloak" || error) {
    const signInHref = `${api}/api/auth/login`;
    return <ProjectLanding signInHref={signInHref} startHref={`${signInHref}?register=true`}
      onAuthStart={rememberDestination}
      signInFailed={new URLSearchParams(window.location.search).get("signin") === "failed"}
      connectionError={error} />;
  }

  return (
    <OnboardingFrame title="Welcome to Project HQ." description="Checking your sign-in status.">
      <span role="status" className="hq-onboarding-sr">Checking sign-in status…</span>
    </OnboardingFrame>
  );
}
