// Polls a health URL until it answers 200.
// node tools/healthcheck.mjs <url> [--retries 10] [--delay 5] [--require-db]
const [url, ...rest] = process.argv.slice(2);
if (!url) { console.error("usage: healthcheck.mjs <url> [--retries N] [--delay SECONDS] [--require-db]"); process.exit(2); }
const opt = (n, d) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? Number(rest[i + 1]) : d; };
const retries = opt("retries", 10), delay = opt("delay", 5), needDb = rest.includes("--require-db");
const sleep = s => new Promise(r => setTimeout(r, s * 1000));

for (let i = 1; i <= retries; i++) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    const body = await res.json().catch(() => ({}));
    if (res.ok && (!needDb || body.database === "connected")) { console.log(`OK (${i}/${retries})`, JSON.stringify(body)); process.exit(0); }
    console.log(`not ready (${i}/${retries}): HTTP ${res.status} ${JSON.stringify(body)}`);
  } catch (e) { console.log(`not ready (${i}/${retries}): ${e.message}`); }
  if (i < retries) await sleep(delay);
}
console.error("Health check failed"); process.exit(1);
