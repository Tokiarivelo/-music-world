"""`/api/auth`: Google sign-in (bridged from Auth.js), session and sign-out (06-template-store requirement 1)."""

import hmac
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, Header, Request, Response, status

from music_world.accounts.application.use_cases.sign_in import SignedIn
from music_world.accounts.domain.model import User
from music_world.schemas.account import AuthSession, GoogleSignIn
from music_world.shared.auth import (
    CSRF_COOKIE,
    SAFE_METHODS,
    SESSION_COOKIE,
    AuthRequiredError,
    CsrfFailedError,
    CurrentCaller,
    client_ip,
)
from music_world.shared.container import AccountServices
from music_world.shared.errors import RateLimitedError
from music_world.shared.http import ERROR_RESPONSES
from music_world.shared.settings import Settings


def _origin(url: str) -> str:
    parts = urlsplit(url)
    return f"{parts.scheme}://{parts.netloc}".lower()


def _services(request: Request) -> AccountServices:
    """Also refuses cross-origin unsafe requests in production (login CSRF, design § Accounts)."""
    settings: Settings = request.app.state.container.settings
    origin = request.headers.get("origin")
    if (
        settings.app_env == "production"
        and request.method not in SAFE_METHODS
        and origin is not None
        and origin.lower() != _origin(settings.public_base_url)
    ):
        raise CsrfFailedError("cross-origin request refused")
    services: AccountServices = request.app.state.container.accounts
    return services


Services = Annotated[AccountServices, Depends(_services)]

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _session(user: User | None, services: AccountServices) -> AuthSession:
    if user is None:
        return AuthSession(user=None)
    payload: dict[str, object] = {"user": {"id": user.id, "email": user.email, "displayName": user.display_name}}
    if services.moderators.is_moderator(user.email):
        payload["moderator"] = True  # left unset (so absent from the JSON) for everyone else
    return AuthSession.model_validate(payload)


def _set_cookies(response: Response, signed_in: SignedIn, settings: Settings) -> None:
    max_age = settings.session_ttl_days * 86400
    common = {"max_age": max_age, "path": "/", "samesite": "lax", "secure": settings.session_cookie_secure}
    response.set_cookie(SESSION_COOKIE, signed_in.session_token, httponly=True, **common)  # type: ignore[arg-type]
    response.set_cookie(CSRF_COOKIE, signed_in.csrf_token, httponly=False, **common)  # type: ignore[arg-type]


def _clear_cookies(response: Response, settings: Settings) -> None:
    for name, http_only in ((SESSION_COOKIE, True), (CSRF_COOKIE, False)):
        response.delete_cookie(
            name, path="/", samesite="lax", secure=settings.session_cookie_secure, httponly=http_only
        )


@router.post(
    "/google",
    response_model=AuthSession,
    response_model_exclude_unset=True,
    summary="Open a session for a Google-verified address (called by the web server only, shared secret)",
    responses={401: ERROR_RESPONSES[401], 403: ERROR_RESPONSES[403], 429: ERROR_RESPONSES[429]},
)
async def sign_in_google(
    body: GoogleSignIn,
    request: Request,
    response: Response,
    services: Services,
    x_auth_secret: Annotated[str | None, Header()] = None,
) -> AuthSession:
    settings: Settings = request.app.state.container.settings
    expected = settings.auth_internal_secret.get_secret_value() if settings.auth_internal_secret else ""
    # Not configured or wrong secret: the same answer, so nothing is learned about the setup.
    if not expected or not hmac.compare_digest((x_auth_secret or "").encode(), expected.encode()):
        raise AuthRequiredError("sign-in is not available")
    if not await services.verify_ip_limiter.allow(client_ip(request)):
        raise RateLimitedError("too many sign-in attempts, try again later")
    signed_in = await services.sign_in_google.execute(body.email, body.name)
    _set_cookies(response, signed_in, settings)
    return _session(signed_in.user, services)


@router.get(
    "/session",
    response_model=AuthSession,
    response_model_exclude_unset=True,
    summary="Who is signed in (`user` is null when nobody is)",
)
async def get_session(request: Request, services: Services) -> AuthSession:
    return _session(await services.resolve_session.execute(request.cookies.get(SESSION_COOKIE)), services)


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Sign out: deletes the session and clears the cookies",
    responses={403: ERROR_RESPONSES[403]},
)
async def logout(request: Request, services: Services, _: CurrentCaller) -> Response:
    await services.sign_out.execute(request.cookies.get(SESSION_COOKIE))
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    _clear_cookies(response, request.app.state.container.settings)
    return response
