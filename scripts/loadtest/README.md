# Load test

[k6](https://k6.io) script `multi-user.k6.js`: 20 virtual users (default) read `/api/health`, the gallery and the demo
song for 3 minutes; with `UPLOAD_FILE` one in ten also uploads a song and polls its job.

```bash
k6 run -e BASE_URL=http://localhost:3000 scripts/loadtest/multi-user.k6.js
k6 run -e BASE_URL=https://<domain> -e VUS=50 -e UPLOAD_FILE=song.mp3 scripts/loadtest/multi-user.k6.js
```

Targets (thresholds in the script): reads p95 < 800 ms and under 1 % errors, job polls p95 < 500 ms. Run it against a
staging stack, never against a host you do not own. Upload answers 202, 429 (`RATE_LIMITED`, `TOO_MANY_JOBS`) and 503
(`QUEUE_FULL`) all count as clean.
