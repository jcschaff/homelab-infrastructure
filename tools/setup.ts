// One-time local setup for a clone: enable the leak-guard hooks and record
// where the private site repository is. Both settings live in .git/config,
// which is never committed.
//
//   npm run setup -- <path-to-private-site-repo>
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { REPO_ROOT, siteDir } from "./lib/sitedir.ts";

const git = (...a: string[]) => execFileSync("git", a, { cwd: REPO_ROOT, encoding: "utf8" }).trim();

const arg = process.argv[2];
if (arg) {
  const abs = resolve(process.cwd(), arg);
  if (!existsSync(abs)) {
    console.error(`setup: ${abs} does not exist`);
    process.exit(2);
  }
  git("config", "--local", "homelab.siteDir", abs);
}
git("config", "--local", "core.hooksPath", "tools/hooks");

const dir = siteDir();
console.log(`hooks:    ${git("config", "--get", "core.hooksPath")}`);
console.log(`site dir: ${dir ?? "NOT SET (commits will be refused; pass the path)"}`);
if (dir && !existsSync(join(dir, "denylist.yaml"))) {
  console.log("denylist: MISSING in the site dir (commits will be refused)");
}
