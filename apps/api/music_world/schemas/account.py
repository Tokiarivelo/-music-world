"""Accounts contracts: the signed-in session (06-template-store requirement 1)."""

from pydantic import ConfigDict, Field

from music_world.schemas.base import ContractModel

SESSION_SCHEMA_ID = "music-world.session.v1"


class SessionUser(ContractModel):
    id: str
    email: str = Field(description="Only ever returned to its owner.")
    display_name: str = Field(description="Public author name in the template store.")


class AuthSession(ContractModel):
    """`GET /api/auth/session`: who is signed in (`user` is null when nobody is)."""

    model_config = ConfigDict(
        title="AuthSession",
        json_schema_extra={
            "examples": [
                {"user": {"id": "0193…", "email": "ada@example.com", "displayName": "creator-1a2b3c"}},
                {"user": None},
            ]
        },
    )

    user: SessionUser | None
    moderator: bool | None = Field(
        default=None, description="`true` only for a moderator; absent for everyone else (10-template-moderation)."
    )


class GoogleSignIn(ContractModel):
    """`POST /api/auth/google` body, sent by the web server after Google verified the address."""

    email: str = Field(min_length=3, max_length=254)
    name: str | None = Field(default=None, max_length=200, description="Google profile name, the default public author name.")
