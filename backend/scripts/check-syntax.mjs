// Syntax-checks every backend source and test file with `node --check` (no extra dependencies).
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const roots = ["src", "tests", "scripts", "knexfile.js"];
const files = [];
const walk = (p) => {
  if (statSync(p).isDirectory()) readdirSync(p).forEach((f) => walk(join(p, f)));
  else if (/\.(m?js)$/.test(p)) files.push(p);
};
roots.forEach(walk);
let failed = 0;
for (const f of files) {
  try {
    execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
  } catch (err) {
    failed++;
    console.error(`✖ ${f}\n${err.stderr?.toString() || err.message}`);
  }
}
console.log(failed ? `${failed} file(s) failed` : `✔ ${files.length} files OK`);
process.exit(failed ? 1 : 0);
