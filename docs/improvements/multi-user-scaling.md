# Multi-user scaling plan

Goal: several people connected at once (uploads, analysis, director, store) without one user starving the others and
without per-process state. Target: the single OVHcloud instance (2 uvicorn workers, 1 arq worker), able to scale to more.

Already in place (checked 2026-12): ownership checks (404), async API, Redis + arq jobs with stage resume,
**analysis cache by audio hash** (`CreateProject` returns the stored analysis, no job), director cache by hash,
S3 storage, worker memory limit, Caddy cache headers (B4).

## Checklist

- [x] **M1 Shared rate limit.** Redis sliding window behind a `RateLimiter` port; in-memory kept for tests and when
      Redis is down (fail open, logged). Same limits across uvicorn workers and instances.
- [x] **M2 Database pool.** Explicit `DB_POOL_SIZE`, `DB_MAX_OVERFLOW`, `DB_POOL_TIMEOUT_SEC`; total below
      Postgres `max_connections`.
- [ ] **M3 Queue fairness.** Max active analysis jobs per user (`ANALYSIS_MAX_ACTIVE_PER_USER`, 429 `TOO_MANY_JOBS`);
      identical audio uploaded while its analysis is already queued or running joins that job instead of enqueuing another.
- [ ] **M4 Queue visibility.** `GET /api/jobs/{id}` returns `queue_position` for queued jobs; the upload page shows it.
- [ ] **M5 Light jobs apart.** Separate arq queue (`light`) for lyrics search and demo jobs so they do not wait behind
      Demucs; a second compose service `worker-light`.
- [ ] **M6 Backpressure.** Refuse a new analysis with 503 `QUEUE_FULL` above `ANALYSIS_QUEUE_MAX_DEPTH`.
- [ ] **M7 Scale worker.** Document `docker compose up --scale worker=N` and the RAM/CPU rule (`max_jobs`).
- [ ] **M8 Read caching.** `Cache-Control` / ETag on audio, stems and published templates (check what B4 already covers).
- [ ] **M9 Load test.** k6 script `scripts/loadtest/` (20 users: sign in, list, play, one upload), thresholds in docs.

Each item: tests, docs (`infrastructure.md`, `env.md`, `.env.example`, `README.md`) in the same commit.
