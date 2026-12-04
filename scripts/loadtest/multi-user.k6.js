// Multi-user load test (k6): many visitors read the gallery and the demo song, a few upload.
//   k6 run -e BASE_URL=https://music-world.example -e VUS=20 scripts/loadtest/multi-user.k6.js
//   Add -e UPLOAD_FILE=path/to/song.mp3 to make 1 visitor in 10 upload it once (k6 reads the
//   file once). Uploads are rate limited per IP: expect 429 beyond the limit, 503 when the queue is full.
// Thresholds are the targets for the single OVHcloud instance (see docs/improvements/multi-user-scaling.md).
import http from "k6/http";
import { check, sleep } from "k6";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const VUS = Number(__ENV.VUS || 20);
const UPLOAD = __ENV.UPLOAD_FILE ? open(__ENV.UPLOAD_FILE, "b") : null;

export const options = {
  stages: [
    { duration: "30s", target: VUS },
    { duration: "2m", target: VUS },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    "http_req_failed{kind:read}": ["rate<0.01"],
    "http_req_duration{kind:read}": ["p(95)<800"],
    "http_req_duration{kind:poll}": ["p(95)<500"],
    // 429 (rate limit, per-user cap) and 503 (queue full) are expected answers under load, not failures.
    "checks{check:upload answered cleanly}": ["rate>0.99"],
  },
};

export default function () {
  const read = { tags: { kind: "read" } };
  check(http.get(`${BASE_URL}/api/health`, read), { "health 200": (r) => r.status === 200 });
  check(http.get(`${BASE_URL}/api/templates?limit=12`, read), { "gallery 200": (r) => r.status === 200 });
  http.get(`${BASE_URL}/demo/neon-nocturne.mp3`, read);

  if (UPLOAD && __VU % 10 === 0 && __ITER === 0) {
    const res = http.post(`${BASE_URL}/api/projects`, { audio: http.file(UPLOAD, "song.mp3", "audio/mpeg") });
    check(res, { "upload answered cleanly": (r) => [202, 429, 503].includes(r.status) }, { check: "upload answered cleanly" });
    const jobId = res.status < 300 ? res.json("jobId") : null;
    for (let i = 0; jobId && i < 20; i++) {
      const job = http.get(`${BASE_URL}/api/jobs/${jobId}`, { tags: { kind: "poll" } });
      if (job.status !== 200 || ["done", "failed"].includes(job.json("status"))) break;
      sleep(3);
    }
  }
  sleep(1 + Math.random() * 2);
}
