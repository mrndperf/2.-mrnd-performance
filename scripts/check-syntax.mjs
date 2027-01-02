import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const failures = [];
const publicRoot = join(process.cwd(), "public");

function checkJavaScript(path, source = null) {
  const args = ["--check", "--input-type=module"];
  if (source === null) args.push(path);
  const result = spawnSync(process.execPath, args, {
    cwd: process.cwd(),
    input: source === null ? undefined : source,
    encoding: "utf8"
  });
  if (result.status !== 0) failures.push({ path, output: result.stderr || result.stdout || "JavaScript syntax error" });
}

function walkPublic(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walkPublic(path);
      continue;
    }
    if (path.endsWith(".js")) checkJavaScript(path);
    if (path.endsWith(".html")) {
      const html = readFileSync(path, "utf8");
      const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
      for (let i = 0; i < scripts.length; i++) {
        if (/\bsrc\s*=/.test(scripts[i][1])) continue;
        checkJavaScript(path + " inline script #" + (i + 1), scripts[i][2]);
      }
    }
  }
}

walkPublic(publicRoot);

if (failures.length) {
  for (const failure of failures) {
    process.stderr.write("\nSYNTAX ERROR: " + failure.path + "\n" + failure.output + "\n");
  }
  process.exitCode = 1;
} else {
  process.stdout.write("Frontend syntax checks passed for public HTML and JavaScript.\n");
}
