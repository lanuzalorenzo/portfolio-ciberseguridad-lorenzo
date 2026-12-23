import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';

// Carga concurrente contra GET /health para comprobar el SLO del rate limit:
// 200 o 429, sin 5xx, y todo 429 con Retry-After entero entre 1 y 60 s.
// No usa datos ni autenticación.

const BASE = __ENV.BASE || 'http://localhost:8080';

const okCount = new Counter('ok_count');
const limitedCount = new Counter('limited_count');
const otherCount = new Counter('other_count');
const serverErrorCount = new Counter('server_error_count');
const retryAfterOk = new Counter('retry_after_ok');
const retryAfterBad = new Counter('retry_after_bad');
const okLatency = new Trend('ok_latency', true);
const limitedLatency = new Trend('limited_latency', true);

export const options = {
  scenarios: {
    carga: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.RATE || 10),
      timeUnit: '1s',
      duration: __ENV.DURATION || '50s',
      preAllocatedVUs: Number(__ENV.VUS || 20),
      maxVUs: Number(__ENV.MAXVUS || 60),
    },
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  discardResponseBodies: true,
};

function retryAfterSeconds(res) {
  const key = Object.keys(res.headers).find((k) => k.toLowerCase() === 'retry-after');
  if (!key) return null;
  const value = res.headers[key];
  if (!/^\d+$/.test(value)) return null;
  const seconds = Number(value);
  return Number.isInteger(seconds) && seconds >= 1 && seconds <= 60 ? seconds : null;
}

export default function () {
  const res = http.get(`${BASE}/health`, { tags: { name: 'health' } });

  if (res.status === 200) {
    okCount.add(1);
    okLatency.add(res.timings.duration);
  } else if (res.status === 429) {
    limitedCount.add(1);
    limitedLatency.add(res.timings.duration);
    const retryAfter = retryAfterSeconds(res);
    if (retryAfter === null) retryAfterBad.add(1);
    else retryAfterOk.add(1);
    check(res, { '429 con Retry-After valido (1-60 s)': () => retryAfter !== null });
  } else {
    otherCount.add(1);
    if (res.status >= 500) serverErrorCount.add(1);
  }

  check(res, { 'estado 200 o 429': (r) => r.status === 200 || r.status === 429 });
}
