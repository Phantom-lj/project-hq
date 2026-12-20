import base64
import hashlib
import os
import secrets
import time
from dataclasses import dataclass
from datetime import timedelta
from functools import cache, cached_property
from urllib.parse import urlencode, urlsplit
from uuid import uuid4

import httpx
import jwt
from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response
from itsdangerous import BadData, URLSafeTimedSerializer
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import IdentityAccount, IdentitySession, now_utc

router = APIRouter(prefix="/api/auth", tags=["identity"])
SESSION_COOKIE = "project_hq_session"
SESSION_PATH = "/api"
OLD_SESSION_PATH = "/api/auth"
FLOW_COOKIE = "project_hq_signin"
FLOW_PATH = "/api/auth/callback"
FLOW_SECONDS = 300
SESSION_SECONDS = 8 * 60 * 60
LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout"
AUTH_HEADERS = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"}


def loopback_url(name: str, *, origin: bool = False) -> str:
    value = os.environ.get(name, "").rstrip("/")
    parsed = urlsplit(value)
    if (
        parsed.scheme not in {"http", "https"}
        or parsed.hostname not in {"localhost", "127.0.0.1", "::1"}
        or parsed.username is not None
        or parsed.query
        or parsed.fragment
        or (origin and parsed.path)
    ):
        raise RuntimeError(f"{name} must be a loopback URL for the local identity milestone.")
    return value


@dataclass(frozen=True)
class IdentitySettings:
    issuer: str
    backchannel_issuer: str
    web_origin: str
    api_origin: str
    client_id: str
    flow_secret: str

    @property
    def callback_url(self) -> str:
        return self.api_origin + FLOW_PATH

    @property
    def secure_cookie(self) -> bool:
        return self.api_origin.startswith("https:")

    @cached_property
    def flow_signer(self) -> URLSafeTimedSerializer:
        return URLSafeTimedSerializer(
            self.flow_secret, salt="project-hq-oidc-signin", signer_kwargs={"digest_method": hashlib.sha256}
        )

    @cached_property
    def jwks(self) -> jwt.PyJWKClient:
        return jwt.PyJWKClient(self.provider_url("certs", internal=True), timeout=5)

    def provider_url(self, endpoint: str, *, internal: bool = False) -> str:
        issuer = self.backchannel_issuer if internal else self.issuer
        return f"{issuer}/protocol/openid-connect/{endpoint}"

    def verify_token(self, encoded: str, required_claims: list[str]) -> dict:
        kid = jwt.get_unverified_header(encoded).get("kid")
        if not isinstance(kid, str) or not kid:
            raise jwt.InvalidTokenError("Token signing key is missing.")
        key = self.jwks.get_signing_key(kid).key
        claims = jwt.decode(
            encoded,
            key,
            algorithms=["RS256"],
            issuer=self.issuer,
            audience=self.client_id,
            options={"require": ["iss", "aud", "iat", *required_claims]},
        )
        audience = claims["aud"]
        authorized_party = claims.get("azp")
        multiple_audiences = isinstance(audience, list) and len(audience) > 1
        if (multiple_audiences or authorized_party is not None) and authorized_party != self.client_id:
            raise jwt.InvalidTokenError("Unexpected authorized party.")
        return claims


@cache
def identity_settings() -> IdentitySettings | None:
    mode = os.environ.get("PROJECT_HQ_AUTH_MODE", "legacy")
    if mode == "legacy":
        return None
    if mode != "keycloak":
        raise RuntimeError("PROJECT_HQ_AUTH_MODE must be legacy or keycloak.")
    issuer = loopback_url("KEYCLOAK_ISSUER")
    web = loopback_url("PROJECT_HQ_WEB_ORIGIN", origin=True)
    api = loopback_url("PROJECT_HQ_API_ORIGIN", origin=True)
    if (urlsplit(web).hostname, urlsplit(web).scheme) != (urlsplit(api).hostname, urlsplit(api).scheme):
        raise RuntimeError("The web and API origins must use the same loopback host and scheme.")
    secret = os.environ.get("PROJECT_HQ_SIGNIN_SECRET", "")
    if len(secret) < 32:
        raise RuntimeError("Set PROJECT_HQ_SIGNIN_SECRET to at least 32 random characters.")
    backchannel = os.environ.get("KEYCLOAK_BACKCHANNEL_ISSUER", issuer).rstrip("/")
    parsed = urlsplit(backchannel)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username is not None
        or parsed.query
        or parsed.fragment
        or parsed.path != urlsplit(issuer).path
    ):
        raise RuntimeError("KEYCLOAK_BACKCHANNEL_ISSUER must address the configured realm.")
    return IdentitySettings(
        issuer, backchannel, web, api, os.environ.get("KEYCLOAK_CLIENT_ID", "project-hq"), secret
    )


def require_identity() -> IdentitySettings:
    settings = identity_settings()
    if settings is None:
        raise HTTPException(status_code=404, detail="Local identity mode is disabled.")
    return settings


def require_legacy_notion() -> None:
    if identity_settings() is not None:
        raise HTTPException(status_code=403, detail="Notion sync is unavailable in workspace mode.")


def require_write_origin(request: Request, settings: IdentitySettings) -> None:
    if request.headers.get("origin") != settings.web_origin:
        raise HTTPException(status_code=403, detail="Invalid request origin.")


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def session_cookie(request: Request) -> str | None:
    value = request.cookies.get(SESSION_COOKIE)
    return value if value and len(value) == 43 else None


def redirect(url: str) -> RedirectResponse:
    return RedirectResponse(url, status_code=303, headers=AUTH_HEADERS)


def active_session(request: Request, db: Session, settings: IdentitySettings) -> IdentitySession | None:
    token = session_cookie(request)
    if not token:
        return None
    return db.scalar(
        select(IdentitySession).join(IdentityAccount).where(
            IdentitySession.token_hash == token_hash(token),
            IdentitySession.expires_at > now_utc(),
            IdentityAccount.issuer == settings.issuer,
        )
    )


def require_session(request: Request, db: Session) -> IdentitySession:
    session = active_session(request, db, require_identity())
    if session is None or session.account_id is None:
        raise HTTPException(401, "Sign in to Project HQ.")
    return session


@router.get("/session")
def current_session(request: Request, db: Session = Depends(get_db)):
    settings = identity_settings()
    if settings is None:
        return JSONResponse({"mode": "legacy"}, headers=AUTH_HEADERS)
    session = active_session(request, db, settings)
    identity = {"account_id": session.account_id, "email": session.email} if session else None
    return JSONResponse({"mode": "keycloak", "identity": identity}, headers=AUTH_HEADERS)


@router.get("/login")
def login(register: bool = False, settings: IdentitySettings = Depends(require_identity)):
    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    query = urlencode({
        "client_id": settings.client_id,
        "redirect_uri": settings.callback_url,
        "response_type": "code",
        "scope": "openid email",
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        **({"prompt": "create"} if register else {}),
    })
    response = redirect(f"{settings.provider_url('auth')}?{query}")
    response.set_cookie(
        FLOW_COOKIE, settings.flow_signer.dumps({"state": state, "nonce": nonce, "verifier": verifier}),
        max_age=FLOW_SECONDS, path=FLOW_PATH, httponly=True, secure=settings.secure_cookie, samesite="lax",
    )
    return response


def exchange_code(settings: IdentitySettings, code: str, verifier: str) -> dict:
    result = httpx.post(settings.provider_url("token", internal=True), data={
        "grant_type": "authorization_code",
        "client_id": settings.client_id,
        "code": code,
        "redirect_uri": settings.callback_url,
        "code_verifier": verifier,
    }, timeout=5)
    result.raise_for_status()
    payload = result.json()
    encoded = payload.get("id_token") if isinstance(payload, dict) else None
    if not isinstance(encoded, str):
        raise jwt.InvalidTokenError("Missing ID token.")
    return settings.verify_token(encoded, ["exp", "sub", "sid", "nonce", "email", "email_verified"])


def find_or_create_account(db: Session, issuer: str, subject: str) -> IdentityAccount:
    query = select(IdentityAccount).where(IdentityAccount.issuer == issuer, IdentityAccount.subject == subject)
    account = db.scalar(query)
    if account is not None:
        return account
    try:
        with db.begin_nested():
            account = IdentityAccount(id=str(uuid4()), issuer=issuer, subject=subject)
            db.add(account)
            db.flush()
        return account
    except IntegrityError:
        account = db.scalar(query)
        if account is None:
            raise
        return account


@router.get("/callback")
def callback(
    request: Request, code: str = "", state: str = "", iss: str = "",
    settings: IdentitySettings = Depends(require_identity), db: Session = Depends(get_db),
):
    failed = redirect(f"{settings.web_origin}/?signin=failed")
    failed.delete_cookie(FLOW_COOKIE, path=FLOW_PATH)
    try:
        if not code or len(code) > 4096 or not state or not state.isascii() or iss != settings.issuer:
            return failed
        flow = settings.flow_signer.loads(request.cookies.get(FLOW_COOKIE, ""), max_age=FLOW_SECONDS)
        if not secrets.compare_digest(flow["state"], state):
            return failed
        claims = exchange_code(settings, code, flow["verifier"])
        nonce = claims["nonce"]
        if not isinstance(nonce, str) or not nonce.isascii() or not secrets.compare_digest(nonce, flow["nonce"]):
            return failed
        if claims["email_verified"] is not True or not all(
            isinstance(claims[key], str) and claims[key] and len(claims[key]) <= 255
            for key in ("sub", "sid", "email")
        ):
            return failed
    except (BadData, httpx.HTTPError, jwt.PyJWTError, ValueError, KeyError):
        return failed

    account = find_or_create_account(db, settings.issuer, claims["sub"])
    now = now_utc()
    db.execute(delete(IdentitySession).where(IdentitySession.expires_at <= now))
    previous = session_cookie(request)
    if previous:
        db.execute(delete(IdentitySession).where(IdentitySession.token_hash == token_hash(previous)))
    token = secrets.token_urlsafe(32)
    db.add(IdentitySession(
        token_hash=token_hash(token), provider_session_id=claims["sid"],
        subject=claims["sub"], email=claims["email"], expires_at=now + timedelta(seconds=SESSION_SECONDS),
        account_id=account.id,
    ))
    db.commit()

    response = redirect(f"{settings.web_origin}/")
    response.delete_cookie(FLOW_COOKIE, path=FLOW_PATH)
    response.delete_cookie(SESSION_COOKIE, path=OLD_SESSION_PATH)
    response.set_cookie(
        SESSION_COOKIE, token, max_age=SESSION_SECONDS, path=SESSION_PATH, httponly=True,
        secure=settings.secure_cookie, samesite="lax",
    )
    return response


@router.post("/logout")
def logout(
    request: Request, settings: IdentitySettings = Depends(require_identity),
    db: Session = Depends(get_db),
):
    require_write_origin(request, settings)
    token = session_cookie(request)
    if token:
        db.execute(delete(IdentitySession).where(IdentitySession.token_hash == token_hash(token)))
        db.commit()
    query = urlencode({"client_id": settings.client_id, "post_logout_redirect_uri": f"{settings.web_origin}/"})
    response = redirect(f"{settings.provider_url('logout')}?{query}")
    response.delete_cookie(SESSION_COOKIE, path=SESSION_PATH)
    response.delete_cookie(SESSION_COOKIE, path=OLD_SESSION_PATH)
    return response


@router.post("/backchannel-logout")
def backchannel_logout(
    logout_token: str = Form(max_length=8192), settings: IdentitySettings = Depends(require_identity),
    db: Session = Depends(get_db),
):
    try:
        claims = settings.verify_token(logout_token, ["exp", "jti", "sid", "events"])
        events, sid = claims["events"], claims["sid"]
        if (
            "nonce" in claims
            or not isinstance(events, dict)
            or not isinstance(events.get(LOGOUT_EVENT), dict)
            or not isinstance(sid, str)
            or not 0 < len(sid) <= 255
            or time.time() - claims["iat"] > FLOW_SECONDS
        ):
            raise jwt.InvalidTokenError("Invalid logout event.")
    except (jwt.PyJWTError, ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Invalid provider logout token.") from None

    sessions = delete(IdentitySession).where(IdentitySession.provider_session_id == sid)
    if "sub" in claims:
        sessions = sessions.where(IdentitySession.subject == claims["sub"])
    db.execute(sessions)
    db.commit()
    return Response(status_code=200, headers=AUTH_HEADERS)
