import os
import tempfile
import time
import unittest
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import httpx
import jwt
from alembic import command
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.engine import URL
from sqlalchemy.orm import Session

from app import main
from app.database import get_db, make_engine, migration_config
from app.identity import FLOW_COOKIE, LOGOUT_EVENT, SESSION_COOKIE, identity_settings, token_hash
from app.models import IdentitySession, Project, Task, now_utc

API = "http://localhost:8082"
WEB = "http://localhost:3080"
ISSUER = "http://localhost:8081/realms/project-hq"
EMAIL = "sample-account@example.test"


class IdentityTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    def setUp(self):
        identity_settings.cache_clear()
        self.addCleanup(identity_settings.cache_clear)
        self.enterContext(patch.dict(os.environ, {
            "PROJECT_HQ_AUTH_MODE": "keycloak",
            "KEYCLOAK_ISSUER": ISSUER,
            "KEYCLOAK_BACKCHANNEL_ISSUER": ISSUER,
            "KEYCLOAK_CLIENT_ID": "project-hq",
            "PROJECT_HQ_API_ORIGIN": API,
            "PROJECT_HQ_WEB_ORIGIN": WEB,
            "PROJECT_HQ_SIGNIN_SECRET": "fixture-only-secret-with-more-than-32-characters",
        }))
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.engine = make_engine(URL.create("sqlite", database=str(Path(directory) / "identity.db")))
        self.addCleanup(self.engine.dispose)
        config = migration_config()
        config.attributes["database_url"] = self.engine.url
        command.upgrade(config, "head")

        def test_db():
            with Session(self.engine) as session:
                yield session

        self.enterContext(patch.object(main, "engine", self.engine))
        self.enterContext(patch.dict(main.app.dependency_overrides, {get_db: test_db}))
        self.enterContext(patch.object(jwt.PyJWKClient, "get_signing_key",
                                       return_value=SimpleNamespace(key=self.key.public_key())))
        self.client = self.enterContext(TestClient(main.app, base_url=API, follow_redirects=False))

    def signed(self, **claims):
        timestamp = int(time.time())
        return jwt.encode({
            "iss": ISSUER, "aud": "project-hq", "iat": timestamp, "exp": timestamp + 60,
            "sub": "disposable-user", "sid": "provider-session", **claims,
        }, self.key, algorithm="RS256", headers={"kid": "fixture"})

    def start_flow(self, client=None):
        result = (client or self.client).get("/api/auth/login")
        self.assertEqual(result.status_code, 303)
        self.assertIn("HttpOnly", result.headers["set-cookie"])
        self.assertIn("SameSite=lax", result.headers["set-cookie"])
        query = parse_qs(urlsplit(result.headers["location"]).query)
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertEqual(query["redirect_uri"], [API + "/api/auth/callback"])
        return {key: value[0] for key, value in query.items()}

    def callback(self, flow, client=None, **token_claims):
        encoded = self.signed(**{
            "nonce": flow["nonce"], "email": EMAIL, "email_verified": True, **token_claims,
        })
        response = httpx.Response(200, json={"id_token": encoded},
                                  request=httpx.Request("POST", ISSUER + "/token"))
        with patch("app.identity.httpx.post", return_value=response) as exchange:
            result = (client or self.client).get("/api/auth/callback", params={
                "iss": ISSUER, "state": flow["state"], "code": "disposable-code",
            })
        exchange.assert_called_once()
        self.assertTrue(exchange.call_args.kwargs["data"]["code_verifier"])
        return result

    def test_session_logout_and_project_routes_stay_closed(self):
        self.assertIsNone(self.client.get("/api/auth/session").json()["identity"])
        self.assertEqual(self.client.get("/api/projects").status_code, 401)
        result = self.callback(self.start_flow())
        self.assertEqual(result.headers["location"], WEB + "/")
        self.assertNotIn(FLOW_COOKIE, self.client.cookies)
        cookie = self.client.cookies[SESSION_COOKIE]
        with Session(self.engine) as db:
            row = db.scalar(select(IdentitySession))
            self.assertEqual(row.token_hash, token_hash(cookie))
            self.assertNotEqual(row.token_hash, cookie)
        reply = self.client.get("/api/auth/session")
        self.assertEqual(reply.json()["identity"]["email"], EMAIL)
        self.assertTrue(reply.json()["identity"]["account_id"])
        self.assertEqual(reply.headers["cache-control"], "no-store")
        for method, path in (
            ("GET", "/api/health"), ("GET", "/api/overview"), ("GET", "/api/projects"),
            ("GET", "/api/projects/guess/workspace"), ("GET", "/api/search?q=a"),
            ("POST", "/api/ai/chat"), ("POST", "/api/integrations/notion/sync-all"),
            ("GET", "/api/activity"), ("GET", "/api/integrations/notion/status"),
        ):
            self.assertEqual(self.client.request(method, path).status_code, 403, path)
        unauthorized = self.client.post("/api/auth/logout", headers={"Origin": "http://untrusted.test"})
        self.assertEqual(unauthorized.status_code, 403)
        self.assertIsNotNone(self.client.get("/api/auth/session").json()["identity"])
        logout = self.client.post("/api/auth/logout", headers={"Origin": WEB})
        self.assertEqual(logout.status_code, 303)
        self.assertIn("/protocol/openid-connect/logout?", logout.headers["location"])
        self.client.cookies.set(SESSION_COOKIE, cookie)
        self.assertIsNone(self.client.get("/api/auth/session").json()["identity"])

    def test_rejects_unbound_callbacks_and_invalid_claims(self):
        self.start_flow()
        result = self.client.get("/api/auth/callback", params={
            "iss": ISSUER, "state": "wrong-state", "code": "disposable-code",
        })
        self.assertEqual(result.headers["location"], WEB + "/?signin=failed")
        for invalid in (
            {"nonce": "wrong"}, {"email_verified": False}, {"iss": "http://wrong.test"},
            {"aud": "other-client"}, {"exp": int(time.time()) - 1},
        ):
            with self.subTest(claims=invalid):
                failure = self.callback(self.start_flow(), **invalid)
                self.assertEqual(failure.headers["location"], WEB + "/?signin=failed")
                self.assertNotIn(SESSION_COOKIE, self.client.cookies)

    def test_expired_and_provider_revoked_sessions(self):
        self.callback(self.start_flow())
        account_id = self.client.get("/api/auth/session").json()["identity"]["account_id"]
        with Session(self.engine) as db:
            row = db.scalar(select(IdentitySession))
            row.expires_at = now_utc() - timedelta(seconds=1)
            db.commit()
        self.assertIsNone(self.client.get("/api/auth/session").json()["identity"])
        self.callback(self.start_flow())
        self.assertEqual(self.client.get("/api/auth/session").json()["identity"]["account_id"], account_id)
        endpoint = "/api/auth/backchannel-logout"
        fake = self.client.post(endpoint, data={"logout_token": self.signed(jti="no-event")})
        self.assertEqual(fake.status_code, 400)
        other_subject = self.signed(jti="other", sub="other-user", events={LOGOUT_EVENT: {}})
        self.assertEqual(self.client.post(endpoint, data={"logout_token": other_subject}).status_code, 200)
        self.assertIsNotNone(self.client.get("/api/auth/session").json()["identity"])
        logout = self.signed(jti="logout-event", events={LOGOUT_EVENT: {}})
        self.assertEqual(self.client.post(endpoint, data={"logout_token": logout}).status_code, 200)
        self.assertIsNone(self.client.get("/api/auth/session").json()["identity"])

    def test_copilot_checks_scope_and_uses_read_only_project_context(self):
        owner = self.client
        viewer = self.enterContext(TestClient(main.app, base_url=API, follow_redirects=False))
        guest = self.enterContext(TestClient(main.app, base_url=API))
        self.callback(self.start_flow(owner), client=owner, sub="copilot-owner")
        self.callback(self.start_flow(viewer), client=viewer, sub="copilot-viewer")
        viewer_id = viewer.get("/api/auth/session").json()["identity"]["account_id"]
        origin = {"Origin": WEB}
        workspace = owner.post("/api/workspaces", headers=origin, json={"name": "Copilot fixture"}).json()["id"]
        other = viewer.post("/api/workspaces", headers=origin, json={"name": "Other fixture"}).json()["id"]
        headers = {**origin, "X-Workspace-ID": workspace}
        other_headers = {**origin, "X-Workspace-ID": other}
        project = owner.post("/api/projects", headers=headers, json={
            "name": "Community garden",
            "documents_url": "https://example.test/private-doc",
        }).json()["id"]
        unrelated = owner.post("/api/projects", headers=headers, json={"name": "Unrelated project"}).json()["id"]
        task = owner.post("/api/tasks", headers=headers, json={
            "project_id": project, "title": "Confirm venue", "status": "Blocked", "priority": "P0",
            "assignee": "private-name", "document_url": "https://example.test/private-task-doc",
        }).json()["id"]
        with Session(self.engine) as db:
            db.add_all([
                Task(id="follow-up", workspace_id=workspace, project_id=project, title="Send invitations", depends_on=task),
                Task(id="unrelated", workspace_id=workspace, project_id=unrelated, title="Unrelated task"),
                # Even an inconsistent imported row must stay in its own workspace.
                Task(id="foreign", workspace_id=other, project_id=project, title="Foreign task"),
                *(Task(id=f"done-{index}", workspace_id=workspace, project_id=project,
                       title=f"Finished task {index}", status="Done") for index in range(18)),
            ])
            db.commit()
        self.assertEqual(owner.post(f"/api/workspaces/{workspace}/members", headers=origin, json={
            "account_id": viewer_id, "role": "viewer",
        }).status_code, 201)

        path = "/api/copilot/ask"
        payload = {"project_id": project, "intent": "summary"}
        with patch.dict(os.environ, {"PROJECT_HQ_COPILOT_MODEL": ""}):
            self.assertEqual(owner.get("/api/copilot/status", headers=headers).json(), {"enabled": False})
            self.assertEqual(owner.post(path, headers=headers, json=payload).status_code, 503)
        with (
            patch.dict(os.environ, {"PROJECT_HQ_COPILOT_MODEL": "qwen2.5:1.5b"}),
            patch("app.copilot.generate_answer", return_value="Review the venue.") as generate,
        ):
            self.assertEqual(owner.get("/api/copilot/status", headers=headers).json(), {"enabled": True})
            self.assertEqual(guest.post(path, headers=headers, json=payload).status_code, 401)
            self.assertEqual(owner.post(path, headers=origin, json=payload).status_code, 403)
            self.assertEqual(viewer.post(path, headers={"X-Workspace-ID": workspace}, json=payload).status_code, 403)
            self.assertEqual(viewer.post(path, headers=other_headers, json=payload).status_code, 404)
            self.assertEqual(owner.post(path, headers=other_headers, json=payload).status_code, 404)
            self.assertEqual(owner.post(path, headers=headers, json={**payload, "intent": "create"}).status_code, 422)
            self.assertEqual(owner.post(path, headers=headers, json={**payload, "tools": []}).status_code, 422)
            generate.assert_not_called()

            before = owner.get(f"/api/projects/{project}/workspace", headers=headers).json()
            activity = owner.get("/api/activity", headers=headers).json()
            for intent in ("summary", "suggestions", "priorities", "blockers"):
                with self.subTest(intent=intent):
                    response = viewer.post(path, headers=headers, json={**payload, "intent": intent})
                    self.assertEqual(response.status_code, 200, response.text)
                    self.assertEqual(response.json()["answer"], "Review the venue.")
                    self.assertEqual(response.headers["cache-control"], "no-store")
                    source = response.json()["source"]
                    self.assertEqual(source["project"], "Community garden")
                    self.assertEqual(source["total_tasks"], 20)
                    self.assertEqual(len(source["included_tasks"]), 0 if intent == "summary" else 16)
                    if intent == "blockers":
                        self.assertEqual(response.json()["facts"], [
                            "Confirm venue is marked blocked.",
                            "Send invitations depends on Confirm venue (Blocked).",
                        ])
                    if intent == "summary":
                        self.assertIn("2 open · 1 blocked · 20 total tasks", response.json()["facts"])
                    _, actual_intent, context = generate.call_args.args
                    self.assertEqual(actual_intent, intent)
                    self.assertEqual(context["task_counts"], {"total": 20, "open": 2, "blocked": 1})
                    tasks = context["tasks"]
                    self.assertEqual(tasks[0]["title"], "Confirm venue")
                    self.assertEqual(tasks[1]["prerequisites"], [{"title": "Confirm venue", "status": "Blocked"}])
                    for excluded in ("Foreign task", "Unrelated task", "private-name", "example.test", workspace):
                        self.assertNotIn(excluded, str(context))

            self.assertEqual(owner.get(f"/api/projects/{project}/workspace", headers=headers).json(), before)
            self.assertEqual(owner.get("/api/activity", headers=headers).json(), activity)
            self.assertEqual(viewer.patch(f"/api/tasks/{task}", headers=headers, json={"status": "Done"}).status_code, 403)
            for failure, code in ((httpx.ReadTimeout("timeout"), 504), (httpx.ConnectError("offline"), 503),
                                  (ValueError("invalid response"), 502)):
                generate.side_effect = failure
                response = viewer.post(path, headers=headers, json=payload)
                self.assertEqual(response.status_code, code, response.text)
                self.assertNotIn(str(failure), response.json()["detail"])
            self.assertEqual(owner.delete(
                f"/api/workspaces/{workspace}/members/{viewer_id}", headers=origin,
            ).status_code, 204)
            generate.reset_mock()
            self.assertEqual(viewer.post(path, headers=headers, json=payload).status_code, 404)
            generate.assert_not_called()

    def test_two_accounts_workspace_isolation_and_role_changes(self):
        alice = self.client
        bob = self.enterContext(TestClient(main.app, base_url=API, follow_redirects=False))
        self.callback(self.start_flow(alice), client=alice, sub="alice")
        self.callback(self.start_flow(bob), client=bob, sub="bob", email="bob@example.test")
        alice_id = alice.get("/api/auth/session").json()["identity"]["account_id"]
        bob_id = bob.get("/api/auth/session").json()["identity"]["account_id"]
        self.assertNotEqual(alice_id, bob_id)
        origin = {"Origin": WEB}

        def create_workspace(client, name):
            response = client.post("/api/workspaces", headers=origin, json={"name": name})
            self.assertEqual(response.status_code, 201, response.text)
            return response.json()["id"]

        def project(client, headers, name):
            response = client.post("/api/projects", headers=headers, json={"name": name})
            self.assertEqual(response.status_code, 200, response.text)
            return response.json()["id"]

        with Session(self.engine) as db:
            db.add(Project(id="legacy", name="Legacy private"))
            db.commit()
        alpha = create_workspace(alice, "Alpha")
        beta = create_workspace(bob, "Beta")
        alpha_headers = {**origin, "X-Workspace-ID": alpha}
        beta_headers = {**origin, "X-Workspace-ID": beta}
        self.assertEqual(alice.get("/api/workspaces").json()["items"], [
            {"id": alpha, "name": "Alpha", "role": "owner"},
        ])
        self.assertEqual(bob.get("/api/projects", headers=alpha_headers).status_code, 404)
        self.assertEqual(alice.get("/api/projects", headers=alpha_headers).json()["items"], [])
        self.assertEqual(alice.post("/api/projects", headers={"X-Workspace-ID": alpha}, json={"name": "CSRF"}).status_code, 403)
        alpha_project = project(alice, alpha_headers, "Alpha-only")
        beta_project = project(bob, beta_headers, "Beta-only")
        forged = alice.patch(f"/api/projects/{alpha_project}", headers=alpha_headers, json={"workspace_id": beta})
        self.assertEqual(forged.status_code, 200)
        self.assertEqual(alice.get(f"/api/projects/{alpha_project}", headers=alpha_headers).status_code, 200)
        self.assertEqual(bob.get(f"/api/projects/{alpha_project}", headers=beta_headers).status_code, 404)
        self.assertEqual(bob.get(f"/api/projects/{alpha_project}/workspace", headers=beta_headers).status_code, 404)
        self.assertEqual(bob.patch(f"/api/projects/{alpha_project}", headers=beta_headers, json={"name": "Wrong"}).status_code, 404)
        self.assertEqual(bob.delete(f"/api/projects/{alpha_project}", headers=beta_headers).status_code, 404)
        self.assertEqual(bob.get("/api/projects/legacy", headers=beta_headers).status_code, 404)

        def record(client, headers, kind, project_id, title):
            return client.post(f"/api/{kind}", headers=headers, json={"project_id": project_id, "title": title})

        alice_task = record(alice, alpha_headers, "tasks", alpha_project, "Alpha task").json()["id"]
        for kind in ("tasks", "ideas", "research", "decisions", "milestones"):
            with self.subTest(entity=kind):
                foreign = record(bob, beta_headers, kind, alpha_project, "Foreign association")
                self.assertIn(foreign.status_code, {400, 422})
                local = record(bob, beta_headers, kind, beta_project, f"Beta {kind}")
                self.assertEqual(local.status_code, 200, local.text)
                path = f"/api/{kind}/{local.json()['id']}"
                self.assertEqual(bob.patch(path, headers=beta_headers, json={"project_id": alpha_project}).status_code, 422)
                self.assertEqual(alice.delete(path, headers=alpha_headers).status_code, 404)
                if kind == "tasks":
                    self.assertEqual(bob.patch(path, headers=beta_headers, json={"depends_on": alice_task}).status_code, 422)
        self.assertEqual(bob.get("/api/search?q=Alpha", headers=beta_headers).json()["items"], [])
        self.assertNotIn("Alpha", bob.get("/api/activity", headers=beta_headers).text)
        self.assertEqual(alice.get("/api/health", headers=alpha_headers).json()["counts"], {
            "projects": 1, "tasks": 1, "ideas": 0,
        })
        self.assertNotIn("Alpha", bob.get("/api/overview", headers=beta_headers).text)
        chat = bob.post("/api/ai/chat", headers=beta_headers, json={"message": "priority"})
        self.assertEqual(chat.status_code, 200)
        self.assertIn("Beta tasks", chat.json()["answer"])
        self.assertNotIn("Alpha", chat.json()["answer"])
        self.assertEqual(bob.post("/api/ai/chat", headers=beta_headers, json={
            "message": "summarize", "project_id": alpha_project,
        }).status_code, 404)
        self.assertEqual(alice.get("/api/integrations/notion/status", headers=alpha_headers).status_code, 403)

        members = f"/api/workspaces/{alpha}/members"
        self.assertEqual(bob.post(members, headers=origin, json={"account_id": bob_id, "role": "editor"}).status_code, 404)
        self.assertEqual(alice.post(members, headers=origin, json={"account_id": bob_id, "role": "owner"}).status_code, 422)
        self.assertEqual(alice.post(members, headers=origin, json={"account_id": bob_id, "role": "viewer"}).status_code, 201)
        self.assertEqual(alice.post(members, headers=origin, json={"account_id": bob_id, "role": "viewer"}).status_code, 409)
        self.assertEqual(bob.get(f"/api/projects/{alpha_project}", headers=alpha_headers).status_code, 200)
        self.assertEqual(bob.get(f"/api/projects/{alpha_project}", headers=beta_headers).status_code, 404)
        self.assertEqual(bob.post("/api/projects", headers=alpha_headers, json={"name": "Viewer attempt"}).status_code, 403)
        self.assertEqual(bob.get(members).status_code, 404)
        self.assertEqual(alice.patch(f"{members}/{bob_id}", headers=origin, json={"role": "editor"}).status_code, 200)
        project(bob, alpha_headers, "Shared edit")
        self.assertEqual(alice.delete(f"{members}/{alice_id}", headers=origin).status_code, 409)
        self.assertEqual(alice.delete(f"{members}/{bob_id}", headers=origin).status_code, 204)
        self.assertEqual(bob.get("/api/projects", headers=alpha_headers).status_code, 404)

        with patch.dict(os.environ, {"PROJECT_HQ_AUTH_MODE": "legacy"}):
            identity_settings.cache_clear()
            try:
                self.assertEqual([row["name"] for row in alice.get("/api/projects").json()["items"]], ["Legacy private"])
                self.assertEqual(alice.get(f"/api/projects/{alpha_project}").status_code, 404)
            finally:
                identity_settings.cache_clear()
        config = migration_config()
        config.attributes["database_url"] = self.engine.url
        with self.assertRaisesRegex(RuntimeError, "Workspace data exists"):
            command.downgrade(config, "0002")
