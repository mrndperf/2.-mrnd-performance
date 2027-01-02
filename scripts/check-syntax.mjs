import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const failures = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else yieldFile(path);
  }
}
function yieldFile(path) {
  if (!path.endsWith(".mjs")) return;
  const result = spawnSync(process.execPath, ["--check", path], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) failures.push({ path, output: result.stderr || result.stdout });
}
walk(join(root, "netlify", "functions"));

function checkHtml(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) checkHtml(path);
    else if (path.endsWith(".html")) {
      const html = readFileSync(path, "utf8");
      const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
      for (let i = 0; i < scripts.length; i++) {
        if (/\bsrc\s*=/.test(scripts[i][1])) continue;
        const result = spawnSync(process.execPath, ["--check", "--input-type=module"], {
          cwd: root, input: scripts[i][2], encoding: "utf8"
        });
        if (result.status !== 0) failures.push({ path: path + " inline script #" + (i + 1), output: result.stderr || result.stdout });
      }
    }
  }
}
checkHtml(join(root, "public"));

if (failures.length) {
  for (const failure of failures) {
    process.stderr.write("\nSYNTAX ERROR: " + failure.path + "\n" + failure.output + "\n");
  }
  process.exitCode = 1;
} else {
  process.stdout.write("Syntax checks passed for Netlify functions and inline browser scripts.\n");
}
