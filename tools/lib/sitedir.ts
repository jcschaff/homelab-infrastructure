// Locates the private site repository.
// Order: $HOMELAB_SITE_DIR, then `git config homelab.siteDir` (repo-local,
// set by `npm run setup`, never committed). No fallback: callers decide
// whether a missing site dir is fatal.
import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";

export const REPO_ROOT = resolve(import.meta.dirname, "..", "..");

export function siteDir(): string | null {
  let dir = process.env.HOMELAB_SITE_DIR?.trim();
  if (!dir) {
    try {
      dir = execFileSync("git", ["config", "--get", "homelab.siteDir"], { cwd: REPO_ROOT, encoding: "utf8" }).trim();
    } catch {
      dir = "";
    }
  }
  if (!dir) return null;
  const abs = resolve(REPO_ROOT, dir);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) {
    throw new Error(`site directory not found: ${abs}`);
  }
  if (abs === REPO_ROOT || abs.startsWith(REPO_ROOT + "/")) {
    throw new Error("the site directory must be outside the public repository");
  }
  return abs;
}
