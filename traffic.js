// Traffic generator: node traffic.js [--url http://localhost:3000] [--rps 5] [--duration 60] [--concurrency 10]
// duration 0 = run until Ctrl+C
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const URL_BASE = arg('url', process.env.TARGET_URL || 'http://localhost:3000');
const RPS = Number(arg('rps', 5));
const DURATION = Number(arg('duration', 300));
const MAX_INFLIGHT = Number(arg('concurrency', 10));

// Weighted mix: mostly 200s, some 409 (out of stock) and 404 (unknown sku)
const MIX = [['apple', 45], ['cherry', 35], ['banana', 12], ['nope', 8]];
const pick = () => {
  let r = Math.random() * MIX.reduce((a, [, w]) => a + w, 0);
  for (const [sku, w] of MIX) if ((r -= w) < 0) return sku;
};

const stats = { sent: 0, inflight: 0, dropped: 0, byStatus: {}, errors: 0, totalMs: 0 };
const start = Date.now();
let stopping = false;

async function call() {
  const sku = pick();
  const t = Date.now();
  stats.inflight++; stats.sent++;
  try {
    const r = await fetch(`${URL_BASE}/order/${sku}`);
    await r.arrayBuffer();
    stats.byStatus[r.status] = (stats.byStatus[r.status] || 0) + 1;
  } catch { stats.errors++; }
  finally { stats.inflight--; stats.totalMs += Date.now() - t; }
}

const tick = setInterval(() => {
  if (stopping) return;
  if (stats.inflight >= MAX_INFLIGHT) { stats.dropped++; return; }
  call();
}, 1000 / RPS);

const report = setInterval(() => {
  const done = stats.sent - stats.inflight;
  console.log(`[${Math.round((Date.now() - start) / 1000)}s] sent=${stats.sent} avg=${done ? Math.round(stats.totalMs / done) : 0}ms status=${JSON.stringify(stats.byStatus)} errors=${stats.errors} skipped=${stats.dropped}`);
}, 5000);

function stop() {
  if (stopping) return;
  stopping = true; clearInterval(tick); clearInterval(report);
  const wait = setInterval(() => {
    if (stats.inflight === 0) { clearInterval(wait); console.log('done', JSON.stringify(stats)); process.exit(0); }
  }, 100);
}
process.on('SIGINT', stop); process.on('SIGTERM', stop);
if (DURATION > 0) setTimeout(stop, DURATION * 1000);
console.log(`Sending ~${RPS} req/s to ${URL_BASE} ${DURATION ? `for ${DURATION}s` : 'until Ctrl+C'}`);
