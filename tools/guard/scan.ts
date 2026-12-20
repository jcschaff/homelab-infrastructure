// Leak scanning: pure functions, no git or file-system access.
//
// Two independent checks:
//  1. "synthetic-only": every IPv4 address, MAC address, e-mail address and
//     private-TLD hostname must be on the public allowlist. It needs no private
//     data, so it also runs in public CI.
//  2. "denylist": regexes and SHA-256 hashes of known real identifiers and
//     secrets, kept in the private site repo. It cannot be overridden inline.
import { createHash } from "node:crypto";

export type Finding = {
  check: "synthetic" | "denylist";
  kind: string;
  line: number;
  /** Real value; printed only with --show. */
  value: string;
  /** Safe-to-print form. */
  masked: string;
};

// ---------- allowlist ----------

export type Allowlist = {
  ipv4: { cidr: string; why: string }[];
  macPrefixes: string[];
  emailDomains: string[];
  hostSuffixes: string[];
  syntheticSkipPaths?: string[];
};

export const INLINE_ALLOW = "guard:allow";

// ---------- IPv4 helpers ----------

function ipToInt(ip: string): number | null {
  const p = ip.split(".");
  if (p.length !== 4) return null;
  let n = 0;
  for (const o of p) {
    if (!/^\d{1,3}$/.test(o)) return null;
    const v = Number(o);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

export function parseCidr(cidr: string): { base: number; bits: number } {
  const [ip, b = "32"] = cidr.split("/");
  const n = ipToInt(ip);
  const bits = Number(b);
  if (n === null || !(bits >= 0 && bits <= 32)) throw new Error(`bad CIDR: ${cidr}`);
  return { base: n, bits };
}

function inCidr(ip: number, c: { base: number; bits: number }): boolean {
  if (c.bits === 0) return true;
  const size = 2 ** (32 - c.bits);
  return Math.floor(ip / size) === Math.floor(c.base / size);
}

// ---------- synthetic-only check ----------

const RE_IPV4 = /(?<![\w.])(\d{1,3}(?:\.\d{1,3}){3})(?:\/(\d{1,2}))?(?![\w]|\.\d)/g;
const RE_MAC = /(?<![\w:-])((?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2})(?![\w:-])/gi;
const RE_EMAIL = /(?<![\w.+-])([\w.+-]+)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi;
const PRIVATE_TLDS = ["lan", "local", "home", "internal", "lab", "corp", "localdomain", "home.arpa", "intranet", "private"];
const RE_PRIVATE_HOST = new RegExp(
  String.raw`(?<![\w.-])((?:[a-z0-9-]+\.)+(?:${PRIVATE_TLDS.map((t) => t.replace(".", "\\.")).join("|")}))(?![\w-]|\.[a-z0-9])`,
  "gi",
);

export function scanSynthetic(text: string, allow: Allowlist): Finding[] {
  const cidrs = allow.ipv4.map((a) => parseCidr(a.cidr));
  const out: Finding[] = [];
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (line.includes(INLINE_ALLOW)) return;
    const n = i + 1;
    for (const m of line.matchAll(RE_IPV4)) {
      const ip = ipToInt(m[1]);
      if (ip === null) continue; // e.g. 999.1.1.1: not an address
      const prefix = m[2] === undefined ? 32 : Number(m[2]);
      // 0.0.0.0/0 is "any address" (default route, match-any). It names no network.
      // Exact match only: an allowlist entry with /0 would let every address through.
      if (ip === 0 && prefix === 0) continue;
      // An address/CIDR passes if its whole range sits inside an allowed range.
      const ok = cidrs.some((c) => c.bits <= prefix && inCidr(ip, c));
      if (!ok) out.push({ check: "synthetic", kind: "ipv4", line: n, value: m[0], masked: m[1].split(".")[0] + ".x.x.x" });
    }
    for (const m of line.matchAll(RE_MAC)) {
      const mac = m[1].toLowerCase().replaceAll("-", ":");
      if (!allow.macPrefixes.some((p) => mac.startsWith(p.toLowerCase()))) {
        out.push({ check: "synthetic", kind: "mac", line: n, value: m[1], masked: "xx:xx:xx:xx:xx:xx" });
      }
    }
    for (const m of line.matchAll(RE_EMAIL)) {
      const dom = m[2].toLowerCase();
      if (!allow.emailDomains.some((d) => dom === d || dom.endsWith("." + d))) {
        out.push({ check: "synthetic", kind: "email", line: n, value: m[0], masked: "***@***" });
      }
    }
    for (const m of line.matchAll(RE_PRIVATE_HOST)) {
      const host = m[1].toLowerCase();
      if (!allow.hostSuffixes.some((s) => host === s || host.endsWith("." + s))) {
        const tld = PRIVATE_TLDS.find((t) => host.endsWith("." + t)) ?? "?";
        out.push({ check: "synthetic", kind: "private-host", line: n, value: m[1], masked: "***." + tld });
      }
    }
  });
  return out;
}

// ---------- denylist check ----------

export type Denylist = {
  patterns: { id: string; regex: string; flags?: string }[];
  secret_hashes: { id: string; sha256: string }[];
};

// Tokenizers for the hash check: a secret is found if it appears as a whole
// token under any of these splits. Secrets embedded in a longer token
// without a delimiter are NOT detected (a known limitation of hashing).
const SPLITS = [/\s+/, /[\s"'`=:,;()[\]{}<>]+/, /[\s"'`=:,;()[\]{}<>@/\\|&?#]+/];
const MIN_SECRET_LEN = 6;

export const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

export function compileDenylist(d: Denylist) {
  return {
    patterns: d.patterns.map((p) => ({ id: p.id, re: new RegExp(p.regex, p.flags ?? "i") })),
    hashes: new Map(d.secret_hashes.map((h) => [String(h.sha256).toLowerCase(), h.id])),
  };
}

export function scanDenylist(text: string, d: ReturnType<typeof compileDenylist>): Finding[] {
  const out: Finding[] = [];
  text.split("\n").forEach((line, i) => {
    const n = i + 1;
    for (const p of d.patterns) {
      if (p.re.test(line)) out.push({ check: "denylist", kind: p.id, line: n, value: "(pattern)", masked: "(pattern)" });
    }
    if (d.hashes.size === 0) return;
    const seen = new Set<string>();
    for (const split of SPLITS) {
      for (const tok of line.split(split)) {
        if (tok.length < MIN_SECRET_LEN || seen.has(tok)) continue;
        seen.add(tok);
        const id = d.hashes.get(sha256(tok));
        if (id) out.push({ check: "denylist", kind: id, line: n, value: "(secret)", masked: "(secret)" });
      }
    }
  });
  return out;
}
