"""Google sign-in (the identity is verified by Auth.js in the web app), resolve and end sessions (requirement 1)."""

from dataclasses import dataclass, replace
from datetime import datetime, timedelta

import structlog

from music_world.accounts.application.ports import (
    Clock,
    IdGenerator,
    SessionRepository,
    TokenGenerator,
    UserRepository,
)
from music_world.accounts.domain.model import (
    Session,
    User,
    clean_display_name,
    default_display_name,
    hash_token,
    normalize_email,
)

log = structlog.get_logger(__name__)

MAX_TOKEN_LENGTH = 128


@dataclass(frozen=True)
class SignedIn:
    user: User
    session_token: str
    csrf_token: str
    expires_at: datetime


class SignInWithGoogle:
    """Opens a session for an address Google has verified (the web app checked it with Auth.js and proves it to this
    API with a shared secret). The account is created on first sign-in."""

    def __init__(
        self,
        users: UserRepository,
        sessions: SessionRepository,
        new_token: TokenGenerator,
        new_id: IdGenerator,
        clock: Clock,
        *,
        session_ttl: timedelta,
    ) -> None:
        self._users, self._sessions = users, sessions
        self._new_token, self._new_id, self._clock, self._ttl = new_token, new_id, clock, session_ttl

    async def execute(self, raw_email: str, raw_name: str | None = None) -> SignedIn:
        email, now, name = normalize_email(raw_email), self._clock(), clean_display_name(raw_name)
        user = await self._users.get_by_email(email)
        if user is None:
            user_id = self._new_id()
            user = User(user_id, email, name or default_display_name(user_id), now)
            await self._users.add(user)
        elif name and user.display_name == default_display_name(user.id):
            # Still the generated pseudonym: take the Google name. A name the account already has is never overwritten.
            user = replace(user, display_name=name)
            await self._users.rename(user.id, name)
        session_token = self._new_token()
        expires = now + self._ttl
        await self._sessions.add(Session(hash_token(session_token), user.id, expires, now))
        log.info("auth.signed_in", user_id=user.id)
        return SignedIn(user, session_token, self._new_token(), expires)


class ResolveSession:
    def __init__(self, sessions: SessionRepository, users: UserRepository, clock: Clock) -> None:
        self._sessions, self._users, self._clock = sessions, users, clock

    async def execute(self, token: str | None) -> User | None:
        if not token or len(token) > MAX_TOKEN_LENGTH:
            return None
        session = await self._sessions.get(hash_token(token))
        if session is None or session.expires_at <= self._clock():
            return None
        return await self._users.get(session.user_id)


class SignOut:
    def __init__(self, sessions: SessionRepository) -> None:
        self._sessions = sessions

    async def execute(self, token: str | None) -> None:
        if token and len(token) <= MAX_TOKEN_LENGTH:
            await self._sessions.delete(hash_token(token))
