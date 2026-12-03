from datetime import timedelta

import pytest

from music_world.accounts.domain.errors import EmailInvalidError
from music_world.accounts.domain.model import hash_token
from music_world.shared.container import build_accounts
from music_world.shared.settings import Settings
from tests.fakes import FakeClock, InMemorySessionRepository, InMemoryUserRepository, SequentialIds


class Tokens:
    def __init__(self) -> None:
        self.n = 0

    def __call__(self) -> str:
        self.n += 1
        return f"tok{self.n:04d}" + "x" * 39


def _accounts():  # type: ignore[no-untyped-def]
    clock = FakeClock()
    repos = InMemoryUserRepository(), InMemorySessionRepository()
    services = build_accounts(
        Settings(app_env="test"), *repos, new_token=Tokens(), new_id=SequentialIds(), clock=clock
    )
    return services, repos, clock


async def test_invalid_address_is_refused() -> None:
    services, *_ = _accounts()
    with pytest.raises(EmailInvalidError):
        await services.sign_in_google.execute("not-an-email")


async def test_sign_in_creates_the_user_once_and_a_hashed_session() -> None:
    services, (users, sessions), _ = _accounts()
    first = await services.sign_in_google.execute(" Ada@Example.com")
    second = await services.sign_in_google.execute("ADA@example.com")
    assert first.user == second.user and len(users.users) == 1 and first.user.email == "ada@example.com"
    assert first.session_token != second.session_token and first.csrf_token != first.session_token
    assert hash_token(first.session_token) in sessions.sessions and first.session_token not in str(sessions.sessions)
    assert await services.resolve_session.execute(first.session_token) == first.user


async def test_expired_session_and_bad_tokens() -> None:
    services, _, clock = _accounts()
    signed_in = await services.sign_in_google.execute("ada@example.com")
    for bad in (None, "", "unknown", "x" * 500):
        assert await services.resolve_session.execute(bad) is None
    clock.now += timedelta(days=31)
    assert await services.resolve_session.execute(signed_in.session_token) is None


async def test_sign_out_deletes_the_session() -> None:
    services, _, _ = _accounts()
    signed_in = await services.sign_in_google.execute("ada@example.com")
    await services.sign_out.execute(signed_in.session_token)
    assert await services.resolve_session.execute(signed_in.session_token) is None
    await services.sign_out.execute(None)
