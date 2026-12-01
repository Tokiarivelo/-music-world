"""Errors of the model import (stable codes, mapped to HTTP in `shared/http.py`)."""

from music_world.shared.errors import MusicWorldError, NotFoundError


class ModelError(MusicWorldError):
    """The file or the metadata is not acceptable (422)."""

    code = "MODEL_INVALID"


class ModelUnsupportedError(ModelError):
    code = "MODEL_UNSUPPORTED"


class ModelTooLargeError(ModelError):
    code = "MODEL_TOO_LARGE"


class ModelQuotaError(MusicWorldError):
    code = "MODEL_QUOTA_EXCEEDED"


class ModelNotFoundError(NotFoundError):
    code = "MODEL_NOT_FOUND"
