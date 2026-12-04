"""Runtime settings, read only from environment variables (never returned by the API)."""

from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from music_world import __version__

MIN_AUTH_SECRET = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore", case_sensitive=False)

    app_env: Literal["development", "test", "production"] = "development"
    app_version: str = __version__
    log_level: str = "INFO"
    api_docs: bool = False

    database_url: str = "postgresql+asyncpg://music_world:music_world@localhost:5432/music_world"
    redis_url: str = "redis://localhost:6379/0"

    s3_endpoint: str | None = None
    s3_region: str | None = None
    s3_bucket: str | None = None
    s3_access_key: SecretStr | None = None
    s3_secret_key: SecretStr | None = None
    # Local object storage used while the S3 settings are incomplete (development, tests).
    storage_dir: str = ".data/storage"

    # Analysis worker (02-music-analysis).
    analysis_min_velocity: float = 0.25
    demucs_model: str = "htdemucs"
    lyrics_provider: Literal["muse", "lrc", "none"] = "muse"
    # Lyrics when the user gives no .lrc: look the track up online (artist + title + duration only leave the server),
    # else transcribe the vocal stem locally with Whisper. Both can be switched off.
    lyrics_lookup: bool = True
    lyrics_asr: bool = True
    lyrics_asr_model: str = "base"  # faster-whisper model: tiny (fastest) | base | small (most accurate)
    lyrics_language: str | None = None  # ISO code to skip language detection; None = detect once per song

    # AI World Director (05-ai-world-director). Keys stay server side and are never returned or logged.
    llm_provider: Literal["muse", "bedrock", "mock"] = "muse"
    meta_api_key: SecretStr | None = None
    meta_base_url: str = "https://api.meta.ai/v1"
    meta_director_model: str = "muse-spark-1.3-contributor"  # cheaper; Meta may train on inputs (see upload notice)
    meta_shape_model: str = "muse-wonder-1.0"
    meta_voice_model: str = "muse-voice-transcribe-1.0"
    meta_spend_cap_usd: float = 1.0
    aws_region: str | None = None
    aws_access_key_id: SecretStr | None = None
    aws_secret_access_key: SecretStr | None = None
    aws_session_token: SecretStr | None = None
    aws_profile: str | None = None
    aws_bearer_token_bedrock: SecretStr | None = None
    bedrock_model_id: str = "anthropic.claude-sonnet-5-5"
    bedrock_shape_model_id: str = "anthropic.claude-opus-5-5"
    director_timeout_sec: float = 30.0
    director_audio_hint: bool = False
    director_rate_limit_per_hour: int = 30

    # Accounts and template store (06-template-store). The shared secret stays server side.
    public_base_url: str = "http://localhost:3000"
    # Google sign-in: Auth.js (web) proves a Google-verified address to `POST /api/auth/google` with this shared secret.
    auth_internal_secret: SecretStr | None = None
    session_ttl_days: int = 30
    session_cookie_secure: bool = True
    auth_rate_limit_per_hour: int = 10
    template_publish_rate_limit_per_hour: int = 10
    template_report_hide_threshold: int = 3
    # Comma-separated e-mails allowed to review reported templates (10-template-moderation). Empty = feature off.
    moderator_emails: str = ""
    upload_rate_limit_per_hour: int = 20
    # Analysis jobs a signed-in user may have queued or running at once (0 = no cap); 429 TOO_MANY_JOBS above.
    analysis_max_active_per_user: int = 2
    # Analyses queued or running across all users above which a new one is refused (0 = unbounded); 503 QUEUE_FULL.
    analysis_queue_max_depth: int = 20
    # arq queue of the short jobs (lyrics search) served by the `worker-light` service. Empty = they share the
    # default queue with the analyses (one worker, development).
    light_queue_name: str = ""
    # Connection pool of each API / worker process (SQLAlchemy defaults are 5 + 10). Keep
    # processes x (db_pool_size + db_max_overflow) below Postgres `max_connections` (100 by default).
    db_pool_size: int = 10
    db_max_overflow: int = 10
    db_pool_timeout_sec: float = 30.0
    # Model import (13-authored-models 4.1): headless Blender that converts FBX / OBJ / USD to GLB. Empty = only GLB is
    # accepted. The run is jailed with bubblewrap; without it nothing is run.
    blender_bin: str = ""
    blender_timeout_seconds: float = 60.0
    # Accept Blender Python scripts (.py) as model imports. User code: it runs only inside the bubblewrap jail, and only
    # when this is true (docs/decisions/005-blend-and-script-import.md). Off by default.
    blender_allow_scripts: bool = False

    @property
    def storage_configured(self) -> bool:
        return bool(self.s3_endpoint and self.s3_bucket and self.s3_access_key and self.s3_secret_key)

    @property
    def muse_configured(self) -> bool:
        return bool(self.meta_api_key and self.meta_api_key.get_secret_value())

    @property
    def bedrock_configured(self) -> bool:
        keys = bool(self.aws_access_key_id and self.aws_secret_access_key)
        return bool(self.aws_region) and (keys or bool(self.aws_profile) or bool(self.aws_bearer_token_bedrock))

    @property
    def docs_enabled(self) -> bool:
        return self.api_docs or self.app_env == "development"

    def production_errors(self) -> list[str]:
        """Settings that would make a production deployment unsafe; the API refuses to start with any of them."""
        if self.app_env != "production":
            return []
        errors: list[str] = []
        if not self.session_cookie_secure:
            errors.append("SESSION_COOKIE_SECURE must be true in production")
        if not (self.auth_internal_secret and len(self.auth_internal_secret.get_secret_value()) >= MIN_AUTH_SECRET):
            errors.append(f"AUTH_INTERNAL_SECRET must be set ({MIN_AUTH_SECRET}+ characters) in production")
        if not self.public_base_url.startswith("https://"):
            errors.append("PUBLIC_BASE_URL must be an https:// origin in production")
        return errors


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
