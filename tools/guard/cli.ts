// Leak guard CLI.
//
//   guard --staged            staged files (pre-commit)
//   guard --push [remote]     commits being pushed; reads pre-push stdin
//   guard --range A..B        commits in a range
//   guard --files             tracked files in the working tree (CI)
//   guard --history           every blob, path and message in history (publication gate)
//   guard add-secret <id>     read a secret from the terminal (no echo); store only its hash
//
// Options: --show prints real matched values (local use only).
// The denylist is required unless GUARD_NO_DENYLIST=1 (public CI only).
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { parse, parseDocument, Document, YAMLSeq, Scalar, isMap } from "yaml";
import { scanSynthetic, scanDenylist, compileDenylist, sha256, type Allowlist, type Denylist, type Finding } from "./scan.ts";
import { REPO_ROOT, siteDir } from "../lib/sitedir.ts";

const git = (args: string[], input?: string) =>
  execFileSync("git", args, { cwd: REPO_ROOT, maxBuffer: 256 * 1024 * 1024, input });
const gitText = (args: string[], input?: string) => git(args, input).toString("utf8");

// Files that must never be committed here, whatever their content.
const FORBIDDEN_PATHS: { re: RegExp; why: string }[] = [
  { re: /(^|\/)Pulumi\.[^/]+\.ya?ml$/, why: "Pulumi stack file (stack config belongs in the site repo)" },
  { re: /(^|\/)\.env(\.(?!example$)[^/]*)?$/, why: ".env file (only .env.example may be committed)" },
  { re: /(^|\/)(id_[a-z0-9_]+|[^/]+\.(pem|key|p12|pfx|kdbx))$/i, why: "key or credential file" },
  { re: /(^|\/)(site\.yaml|denylist\.yaml)$/, why: "private site file (use config/examples)" },
];

const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".heic", ".gif", ".tif", ".tiff", ".webp"]);

type Item = { where: string; path: string | null; content: Buffer };

function loadAllow(): Allowlist {
  return parse(readFileSync(join(REPO_ROOT, "tools/guard/allow.yaml"), "utf8")) as Allowlist;
}

function loadDenylist() {
  if (process.env.GUARD_NO_DENYLIST === "1") {
    console.error("guard: WARNING denylist check skipped (GUARD_NO_DENYLIST=1)");
    return null;
  }
  const dir = siteDir();
  if (!dir) fail("no site directory (set HOMELAB_SITE_DIR or run `npm run setup`); refusing (fail closed)");
  const f = join(dir, "denylist.yaml");
  if (!existsSync(f)) fail(`denylist not found: ${f}; refusing (fail closed)`);
  const d = (parse(readFileSync(f, "utf8")) ?? {}) as Partial<Denylist>;
  return compileDenylist({ patterns: d.patterns ?? [], secret_hashes: d.secret_hashes ?? [] });
}

function fail(msg: string): never {
  console.error(`guard: ${msg}`);
  process.exit(2);
}

const isBinary = (b: Buffer) => b.subarray(0, 8000).includes(0);

// ---------- collectors ----------

function stagedItems(): Item[] {
  const names = gitText(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]).split("\0").filter(Boolean);
  return names.map((p) => ({ where: `:${p}`, path: p, content: git(["show", `:${p}`]) }));
}

function commitItems(shas: string[]): Item[] {
  const items: Item[] = [];
  for (const sha of shas) {
    const short = sha.slice(0, 8);
    items.push({ where: `${short} (message)`, path: null, content: git(["log", "-1", "--format=%B", sha]) });
    const names = gitText(["diff-tree", "--root", "--no-commit-id", "-r", "--name-only", "--diff-filter=ACMR", "-z", sha])
      .split("\0").filter(Boolean);
    for (const p of names) items.push({ where: `${short}:${p}`, path: p, content: git(["show", `${sha}:${p}`]) });
  }
  return items;
}

function isLocalCommit(sha: string): boolean {
  try {
    return execFileSync("git", ["cat-file", "-t", sha], { cwd: REPO_ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() === "commit";
  } catch {
    return false; // not in this repository: cannot exclude it, so scan everything reachable
  }
}

function pushShas(remote: string | undefined): string[] {
  const input = readFileSync(0, "utf8");
  const zero = /^0+$/;
  const shas = new Set<string>();
  for (const l of input.split("\n").filter(Boolean)) {
    const [, localSha, , remoteSha] = l.split(" ");
    if (zero.test(localSha)) continue; // branch deletion
    // Exclude only what the DESTINATION already has: the branch's current tip
    // there, or else that remote's tracking refs. Commits known only from other
    // remotes are scanned again. Without a remote name, scan everything reachable.
    let exclude: string[] = [];
    const known = !!remoteSha && !zero.test(remoteSha) && isLocalCommit(remoteSha);
    if (known) exclude = ["--not", remoteSha];
    else if (remote) exclude = ["--not", `--remotes=${remote}`];
    for (const s of gitText(["rev-list", localSha, ...exclude]).split("\n").filter(Boolean)) shas.add(s);
  }
  return [...shas];
}

function fileItems(): Item[] {
  const names = gitText(["ls-files", "-z"]).split("\0").filter(Boolean);
  return names
    .filter((p) => existsSync(join(REPO_ROOT, p)))
    .map((p) => ({ where: p, path: p, content: readFileSync(join(REPO_ROOT, p)) }));
}

function historyItems(): Item[] {
  const items: Item[] = [];
  const shas = gitText(["rev-list", "--all"]).split("\n").filter(Boolean);
  for (const sha of shas) {
    items.push({ where: `${sha.slice(0, 8)} (message)`, path: null, content: git(["log", "-1", "--format=%B", sha]) });
  }
  const seen = new Set<string>();
  for (const l of gitText(["rev-list", "--all", "--objects"]).split("\n").filter(Boolean)) {
    const [obj, ...rest] = l.split(" ");
    const p = rest.join(" ");
    if (!p || seen.has(obj)) continue;
    if (gitText(["cat-file", "-t", obj]).trim() !== "blob") continue;
    seen.add(obj);
    items.push({ where: `${obj.slice(0, 8)}:${p}`, path: p, content: git(["cat-file", "-p", obj]) });
  }
  // rev-list --objects names each blob once, under one of its paths. The same
  // content can live under other paths too, so check every path of every commit.
  const pathsSeen = new Set(items.filter((i) => i.path).map((i) => i.path as string));
  for (const sha of shas) {
    for (const p of gitText(["ls-tree", "-r", "-z", "--name-only", sha]).split("\0").filter(Boolean)) {
      if (pathsSeen.has(p)) continue;
      pathsSeen.add(p);
      items.push({ where: `${sha.slice(0, 8)}:${p}`, path: p, content: Buffer.alloc(0) });
    }
  }
  return items;
}

// ---------- scanning ----------

function imageMetadataTags(content: Buffer): string[] {
  // exiftool reads stdin with "-"; report any tag outside the basic file/format groups.
  const out = execFileSync("exiftool", ["-j", "-G", "-"], { input: content }).toString("utf8");
  const tags = Object.keys((JSON.parse(out) as Record<string, unknown>[])[0] ?? {});
  return tags.filter((t) => /^(EXIF|XMP|IPTC|GPS|MakerNotes|Photoshop|ICC_Profile|Composite):/.test(t) && !/^Composite:ImageSize|^Composite:Megapixels/.test(t));
}

function scan(items: Item[], show: boolean): number {
  const allow = loadAllow();
  const deny = loadDenylist();
  let count = 0;
  const report = (where: string, f: Finding) => {
    count++;
    console.error(`  ${where}:${f.line}  [${f.check}/${f.kind}]  ${show ? f.value : f.masked}`);
  };
  for (const it of items) {
    if (it.path) {
      const pathText = it.path;
      const bad = FORBIDDEN_PATHS.find((f) => f.re.test(pathText));
      if (bad) {
        count++;
        console.error(`  ${it.where}  [path/forbidden]  ${bad.why}`);
      }
      for (const f of scanSynthetic(pathText, allow)) report(`${it.where} (path)`, f);
      if (deny) for (const f of scanDenylist(pathText, deny)) report(`${it.where} (path)`, f);
    }
    if (isBinary(it.content)) {
      if (it.path && IMAGE_EXT.has(extname(it.path).toLowerCase())) {
        const tags = imageMetadataTags(it.content);
        if (tags.length) {
          count++;
          console.error(`  ${it.where}  [image/metadata]  ${tags.length} metadata tags (strip with: exiftool -all= <file>)`);
        }
      }
      continue;
    }
    const text = it.content.toString("utf8");
    const skipSynthetic = it.path !== null && (allow.syntheticSkipPaths ?? []).includes(it.path);
    if (!skipSynthetic) for (const f of scanSynthetic(text, allow)) report(it.where, f);
    if (deny) for (const f of scanDenylist(text, deny)) report(it.where, f);
  }
  return count;
}

// ---------- add-secret ----------

async function addSecret(id: string) {
  if (!id || !/^[a-z0-9-]+$/.test(id)) fail("usage: guard add-secret <id>   (id: lowercase letters, digits, dashes)");
  const dir = siteDir();
  if (!dir) fail("no site directory");
  if (!process.stdin.isTTY) fail("add-secret needs an interactive terminal (the secret is read without echo)");
  const secret = await readHidden(`secret for "${id}": `);
  if (secret.length < 6) fail("too short to check reliably (minimum 6 characters)");
  const f = join(dir, "denylist.yaml");
  // Edit the YAML document in place so comments and layout are preserved.
  const doc = existsSync(f) ? parseDocument(readFileSync(f, "utf8")) : new Document({ patterns: [], secret_hashes: [] });
  const list = (doc.get("secret_hashes") as YAMLSeq | undefined) ?? new YAMLSeq();
  list.items = list.items.filter((it) => !(isMap(it) && it.get("id") === id));
  const hash = new Scalar(sha256(secret));
  hash.type = Scalar.QUOTE_SINGLE; // always a string, never read back as a number
  const entry = doc.createNode({ id, sha256: hash });
  entry.flow = true;
  list.add(entry);
  list.flow = false;
  doc.set("secret_hashes", list);
  writeFileSync(f, doc.toString({ lineWidth: 0 }));
  console.error(`guard: stored SHA-256 of "${id}" in ${f}`);
}

function readHidden(prompt: string): Promise<string> {
  return new Promise((res) => {
    process.stderr.write(prompt);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    let buf = "";
    stdin.on("data", (chunk: Buffer) => {
      for (const ch of chunk.toString("utf8")) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          process.stderr.write("\n");
          return res(buf);
        }
        if (ch === "\u0003") process.exit(130);
        if (ch === "\u007f") buf = buf.slice(0, -1);
        else buf += ch;
      }
    });
  });
}

// ---------- main ----------

const args = process.argv.slice(2);
const show = args.includes("--show");
const mode = args.find((a) => a !== "--show");

let items: Item[];
switch (mode) {
  case "add-secret":
    await addSecret(args[args.indexOf("add-secret") + 1]);
    process.exit(0);
  case "--staged": items = stagedItems(); break;
  case "--push": {
    const next = args[args.indexOf("--push") + 1];
    items = commitItems(pushShas(next && !next.startsWith("--") ? next : undefined));
    break;
  }
  case "--range": {
    const r = args[args.indexOf("--range") + 1] ?? fail("--range needs A..B");
    items = commitItems(gitText(["rev-list", r]).split("\n").filter(Boolean));
    break;
  }
  case "--files": items = fileItems(); break;
  case "--history": items = historyItems(); break;
  default:
    fail("usage: guard --staged | --push | --range A..B | --files | --history | add-secret <id>  [--show]");
}

const n = scan(items, show);
if (n > 0) {
  console.error(`guard: ${n} finding(s) in ${items.length} item(s). Values are masked; rerun with --show locally.`);
  console.error(`guard: synthetic findings may be allowed with "guard:allow" on the line; denylist findings may not.`);
  process.exit(1);
}
console.error(`guard: ok (${items.length} item(s) scanned)`);
