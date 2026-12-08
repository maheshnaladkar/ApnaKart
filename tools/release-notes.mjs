// Prints release notes from git history since the last tag (or all commits): node tools/release-notes.mjs [fromRef]
import { execSync } from "child_process";
const sh = c => { try { return execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
const from = process.argv[2] || sh("git describe --tags --abbrev=0");
const log = sh(`git log ${from ? from + ".." : ""}HEAD --pretty=format:%s`).split("\n").filter(Boolean);
const groups = { feat: "Features", fix: "Fixes", docs: "Docs", chore: "Maintenance", other: "Other" };
const out = Object.fromEntries(Object.keys(groups).map(k => [k, []]));
for (const s of log) { const m = s.match(/^(feat|fix|docs|chore)(\(.+?\))?:\s*(.*)/i); (m ? out[m[1].toLowerCase()] : out.other).push(m ? m[3] : s); }
console.log(`# Release notes${from ? ` (since ${from})` : ""}\n`);
for (const [k, t] of Object.entries(groups)) if (out[k].length) console.log(`## ${t}\n${out[k].map(x => `- ${x}`).join("\n")}\n`);
