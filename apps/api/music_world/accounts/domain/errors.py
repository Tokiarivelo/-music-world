"""Accounts errors (stable codes, mapped to HTTP in `shared/http.py`)."""

from music_world.shared.errors import MusicWorldError


class EmailInvalidError(MusicWorldError):
    code = "EMAIL_INVALID"
