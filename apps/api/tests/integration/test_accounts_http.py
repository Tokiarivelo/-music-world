"""Google sign-in end to end, cookies, CSRF and project ownership (06-template-store requirements 1, 2)."""

from typing import Any

from httpx import ASGITransport, AsyncClient

from music_world.main import create_app
from music_world.shared.container import Container
from music_world.shared.settings import Settings
from tests.fakes import StaticProbe, wav_bytes
from tests.integration.test_http import LifespanManager, make_container

AUTH_SECRET = "s" * 40
SECRET_HEADER = {"X-Auth-Secret": AUTH_SECRET}


def _app(**settings: Any) -> Any:
    def factory(s: Settings) -> Container:
        return make_container(s, StaticProbe("ok"))

    return create_app(Settings(**{"app_env": "test", "auth_internal_secret": AUTH_SECRET, **settings}), factory)


def _client(app: Any) -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="https://test")


async def sign_in(client: AsyncClient, email: str = "ada@example.com") -> str:
    """Signs `client` in as the web server does after Google; returns the CSRF token for `X-CSRF-Token`."""
    done = await client.post("/api/auth/google", json={"email": email}, headers=SECRET_HEADER)
    assert done.status_code == 200, done.text
    return client.cookies["mw_csrf"]


async def test_sign_in_flow_sets_secure_cookies_and_signs_out() -> None:
    async with _client(_app()) as c, LifespanManager(c):
        assert (await c.get("/api/auth/session")).json() == {"user": None}
        done = await c.post("/api/auth/google", json={"email": "Ada@Example.com"}, headers=SECRET_HEADER)
        cookies = done.headers.get_list("set-cookie")
        session = (await c.get("/api/auth/session")).json()
        no_csrf = await c.post("/api/auth/logout")
        out = await c.post("/api/auth/logout", headers={"X-CSRF-Token": c.cookies["mw_csrf"]})
        after = (await c.get("/api/auth/session")).json()
    assert done.status_code == 200 and done.json()["user"]["email"] == "ada@example.com"
    session_cookie = next(h for h in cookies if h.startswith("mw_session="))
    csrf_cookie = next(h for h in cookies if h.startswith("mw_csrf="))
    for attribute in ("HttpOnly", "Secure", "SameSite=lax", "Path=/", "Max-Age=2592000"):
        assert attribute.lower() in session_cookie.lower()
    assert "httponly" not in csrf_cookie.lower() and "secure" in csrf_cookie.lower()
    assert session["user"]["displayName"].startswith("creator-")
    assert (no_csrf.status_code, no_csrf.json()["error"]["code"]) == (403, "CSRF_FAILED")
    assert out.status_code == 204 and after == {"user": None}


async def test_google_sign_in_needs_the_shared_secret_and_a_valid_address() -> None:
    async with _client(_app()) as c, LifespanManager(c):
        body = {"email": "ada@example.com"}
        missing = await c.post("/api/auth/google", json=body)
        wrong = await c.post("/api/auth/google", json=body, headers={"X-Auth-Secret": "x" * 40})
        bad_email = await c.post("/api/auth/google", json={"email": "nope"}, headers=SECRET_HEADER)
        session = (await c.get("/api/auth/session")).json()
    async with _client(_app(auth_internal_secret=None)) as c, LifespanManager(c):
        unconfigured = await c.post("/api/auth/google", json=body, headers={"X-Auth-Secret": ""})
    assert [r.status_code for r in (missing, wrong, unconfigured)] == [401, 401, 401]
    assert missing.json() == wrong.json() == unconfigured.json()
    assert (bad_email.status_code, bad_email.json()["error"]["code"]) == (422, "EMAIL_INVALID")
    assert session == {"user": None}


async def test_same_google_account_is_the_same_user() -> None:
    app = _app()
    async with _client(app) as a, _client(app) as b, LifespanManager(a):
        await sign_in(a, "ada@example.com")
        await sign_in(b, "ADA@example.com")
        first, second = (await a.get("/api/auth/session")).json(), (await b.get("/api/auth/session")).json()
    assert first["user"]["id"] == second["user"]["id"]


async def test_production_refuses_cross_origin_sign_in() -> None:
    app = _app(app_env="production", public_base_url="https://mw.example")
    async with _client(app) as c, LifespanManager(c):
        body = {"email": "a@b.co"}
        evil = await c.post("/api/auth/google", json=body, headers={**SECRET_HEADER, "Origin": "https://evil.example"})
        ok = await c.post("/api/auth/google", json=body, headers={**SECRET_HEADER, "Origin": "https://mw.example"})
    assert (evil.status_code, ok.status_code) == (403, 200)


async def test_owned_projects_are_404_for_everyone_else() -> None:
    app = _app()
    async with _client(app) as ada, _client(app) as bob, _client(app) as anon, LifespanManager(ada):
        csrf = await sign_in(ada)
        await sign_in(bob, "bob@example.com")
        files = {"audio": ("a.wav", wav_bytes(), "audio/wav")}
        no_csrf = await ada.post("/api/projects", files=files)
        created = (await ada.post("/api/projects", files=files, headers={"X-CSRF-Token": csrf})).json()
        public = (await anon.post("/api/projects", files=files)).json()
        pid = created["projectId"]
        own = await ada.get(f"/api/projects/{pid}")
        paths = [f"/api/projects/{pid}", f"/api/projects/{pid}/audio", f"/api/projects/{pid}/analysis"]
        other = [(await bob.get(p)).status_code for p in paths] + [(await anon.get(p)).status_code for p in paths]
        director = await anon.post(f"/api/projects/{pid}/director", json={})
        anonymous_project = await bob.get(f"/api/projects/{public['projectId']}")
    assert no_csrf.status_code == 403
    assert own.status_code == 200
    assert other == [404] * 6 and director.status_code == 404
    assert director.json()["error"]["code"] == "PROJECT_NOT_FOUND"
    assert anonymous_project.status_code == 200


async def test_session_exposes_moderator_only_to_a_moderator() -> None:
    app = _app(moderator_emails="Mod@Example.com")
    async with _client(app) as c, LifespanManager(c):
        await sign_in(c, "mod@example.com")
        moderator = (await c.get("/api/auth/session")).json()
    async with _client(_app(moderator_emails="mod@example.com")) as c, LifespanManager(c):
        await sign_in(c, "ada@example.com")
        other = (await c.get("/api/auth/session")).json()
    async with _client(_app()) as c, LifespanManager(c):
        await sign_in(c, "mod@example.com")
        disabled = (await c.get("/api/auth/session")).json()
    assert moderator["moderator"] is True
    assert "moderator" not in other and "moderator" not in disabled
