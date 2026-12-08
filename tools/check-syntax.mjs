// Fast syntax check of every .js/.mjs file in a folder (skips node_modules). Catches typos before tests run.
// node tools/check-syntax.mjs backend
import { readdirSync, statSync } from "fs";
import { join } from "path";
import { spawnSync } from "child_process";
const root = process.argv[2] || ".";
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    if (n === "node_modules" || n === "uploads" || n.startsWith(".")) continue;
    const p = join(d, n);
    statSync(p).isDirectory() ? walk(p) : /\.m?js$/.test(n) && files.push(p);
  }
})(root);
let bad = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ["--check", f], { encoding: "utf8" });
  if (r.status !== 0) { bad++; console.error(`SYNTAX ERROR ${f}\n${r.stderr}`); }
}
console.log(`${files.length} files checked, ${bad} with errors`);
process.exit(bad ? 1 : 0);
