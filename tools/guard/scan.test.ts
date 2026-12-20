// Tests plant fake leaks. Every "real-looking" value is assembled at runtime
// so that this file itself passes the guard it tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { scanSynthetic, scanDenylist, compileDenylist, sha256, type Allowlist } from "./scan.ts";

const allow = parse(readFileSync(join(import.meta.dirname, "allow.yaml"), "utf8")) as Allowlist;
const j = (...p: (string | number)[]) => p.join(".");
const kinds = (t: string) => scanSynthetic(t, allow).map((f) => f.kind);

test("private RFC 1918 addresses are flagged", () => {
  assert.deepEqual(kinds(`gateway: ${j(10, 0, 0, 1)}`), ["ipv4"]);
  assert.deepEqual(kinds(`net ${j(192, 168, 1, 0)}/24`), ["ipv4"]);
  assert.deepEqual(kinds(`"${j(172, 16, 5, 9)}"`), ["ipv4"]);
});

test("synthetic and documentation addresses pass", () => {
  assert.deepEqual(kinds(`mgmt: ${j(172, 30, 100, 0)}/24 gw ${j(172, 30, 100, 1)}`), []);
  assert.deepEqual(kinds(`wan ${j(192, 0, 2, 7)} dns ${j(8, 8, 8, 8)} mask ${j(255, 255, 255, 0)}`), []);
  assert.deepEqual(kinds(`bind ${j(0, 0, 0, 0)}:4000 and ${j(127, 0, 0, 1)}`), []);
});

test("a CIDR wider than its allowed range is flagged", () => {
  assert.deepEqual(kinds(`${j(172, 30, 0, 0)}/12`), ["ipv4"]);
});

test("the default route 0.0.0.0/0 passes; other /0 values do not", () => {
  assert.deepEqual(kinds(`route ${j(0, 0, 0, 0)}/0 next-hop ${j(172, 30, 100, 1)}`), []);
  assert.deepEqual(kinds(`${j(10, 0, 0, 0)}/0`), ["ipv4"]);
  assert.deepEqual(kinds(`${j(0, 0, 0, 0)}/8`), ["ipv4"]);
});

test("version-like and invalid dotted numbers", () => {
  assert.deepEqual(kinds(`v${j(1, 2, 3, 4)}`), []); // preceded by a word char
  assert.deepEqual(kinds(j(999, 1, 1, 1)), []);
  assert.deepEqual(kinds(`end of sentence ${j(10, 1, 2, 3)}.`), ["ipv4"]);
});

test("MAC addresses: only locally administered synthetic prefix passes", () => {
  const real = ["a4", "bf", "01", "23", "45", "67"].join(":");
  assert.deepEqual(kinds(`mac ${real}`), ["mac"]);
  assert.deepEqual(kinds(`mac ${real.replaceAll(":", "-")}`), ["mac"]);
  assert.deepEqual(kinds(`mac ${["02", "00", "00", "00", "00", "0a"].join(":")}`), []);
});

test("e-mail addresses outside example domains are flagged", () => {
  assert.deepEqual(kinds(`by someone${"@"}gmail.com`), ["email"]);
  assert.deepEqual(kinds(`admin${"@"}lab.example`), []);
  assert.deepEqual(kinds(`Co-Authored-By: Claude <noreply${"@"}anthropic.com>`), []);
});

test("private-TLD hostnames are flagged; public ones are not", () => {
  assert.deepEqual(kinds(`ssh ${j("pve", "home", "lan")}`), ["private-host"]);
  assert.deepEqual(kinds(`host ${j("idrac-abc", "corp", "internal")}`), ["private-host"]);
  assert.deepEqual(kinds("see github.com and proxmox.lab.example"), []);
});

test("inline allow skips the synthetic check on that line only", () => {
  const t = `a ${j(10, 0, 0, 1)} # guard:allow test\nb ${j(10, 0, 0, 2)}`;
  assert.deepEqual(scanSynthetic(t, allow).map((f) => f.line), [2]);
});

test("findings are masked by default", () => {
  const [f] = scanSynthetic(`x ${j(10, 9, 8, 7)}`, allow);
  assert.equal(f.masked, "10.x.x.x");
});

const secret = ["Pa", "ss", "w0rd", "!x"].join("");
const deny = compileDenylist({
  patterns: [{ id: "real-domain", regex: String.raw`\bmylab\.zz\b` }],
  secret_hashes: [{ id: "device-password", sha256: sha256(secret) }],
});
const dk = (t: string) => scanDenylist(t, deny).map((f) => f.kind);

test("denylist patterns match and ignore inline allow", () => {
  assert.deepEqual(dk("server pve.MyLab.zz # guard:allow"), ["real-domain"]);
});

test("hashed secrets are found as tokens under common delimiters", () => {
  assert.deepEqual(dk(`password ${secret}`), ["device-password"]);
  assert.deepEqual(dk(`password="${secret}"`), ["device-password"]);
  assert.deepEqual(dk(`ssh://root:${secret}@host`), ["device-password"]);
  assert.deepEqual(dk(`pw=${secret}x`), []); // embedded: known limitation
});

test("denylist findings never carry the secret", () => {
  const [f] = scanDenylist(`p ${secret}`, deny);
  assert.equal(JSON.stringify(f).includes(secret), false);
});
