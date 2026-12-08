// Pre-flight check before starting or deploying: node version, dependencies, env values.
// node tools/doctor.mjs            (reads backend/.env if present)
import { existsSync, readFileSync } from "fs";
const issues = [], ok = [];
const env = { ...process.env };
if (existsSync("backend/.env"))
  for (const l of readFileSync("backend/.env", "utf8").split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
const prod = env.NODE_ENV === "production";
(parseInt(process.versions.node) >= 18 ? ok : issues).push(`Node ${process.versions.node} (need >= 18)`);
for (const d of ["backend", "frontend"]) (existsSync(`${d}/node_modules`) ? ok : issues).push(`${d}/node_modules ${existsSync(`${d}/node_modules`) ? "installed" : "missing: run npm run install:all"}`);
(existsSync("frontend/dist") ? ok : (prod ? issues : ok)).push(`frontend/dist ${existsSync("frontend/dist") ? "built" : "not built (npm run build)"}`);
env.MONGO_URI ? ok.push("MONGO_URI set") : issues.push("MONGO_URI is not set");
const s = env.JWT_SECRET || "";
(s.length >= 32 && !/change|example|secret/i.test(s) ? ok : issues).push(s ? `JWT_SECRET length ${s.length} (need 32+ random chars)` : "JWT_SECRET is not set");
if (prod) {
  (/^https:\/\//.test(env.CLIENT_URL || "") ? ok : issues).push(`CLIENT_URL ${env.CLIENT_URL || "(unset)"} should be https:// in production`);
  (env.TRUST_PROXY === "true" ? ok : issues).push("TRUST_PROXY should be true behind Render/Caddy/Nginx");
}
ok.forEach(m => console.log("ok   ", m)); issues.forEach(m => console.log("FIX  ", m));
process.exit(issues.length ? 1 : 0);
