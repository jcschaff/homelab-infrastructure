# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repository is
- A retrospective engineering record of one real single-node homelab, built and run Feb–Oct 2026, then paused (powered down) for cost.
- Parts of its automation are reconstructed in Dec 2026 and validated against the real hardware.
- The repo is intended for publication. Its git history is the reconstruction's own history: never backdate, simulate past development, or copy the original repositories' history.

Two tiers:
- **Operational:** rebuilt, parameterized code validated on the hardware.
- **Historical record:** documented, not re-validated.

Docs are written in the first person ("I" is the owner); the README's authorship note discloses the heavy AI assistance, so docs don't hedge credit sentence by sentence. Narrative docs (README, history, methodology) are plain prose and state uncertainty in words; reference docs label every claim with its evidence status: verified, recalled by the owner, inferred, newly implemented, proposed, or unknown. Never present an assumption or a reconstruction as original fact.

## Public / private split (hard rules)
- **No real deployment values in this repo, ever.** Real addresses, hostnames, domain, MACs, serials, usernames and secrets live in the private site repo. The code finds it via `HOMELAB_SITE_DIR` or `git config homelab.siteDir`.
- Examples, tests and docs use only synthetic values:
  - domain `lab.example`;
  - addresses in `172.30.0.0/16` and the RFC 5737 ranges;
  - MACs `02:00:00:00:00:xx`.
- Tests that need "real-looking" values build them at runtime, so the source file passes the guard.
- Don't read the private site repo or the original private repos unless the task requires it. Never copy their contents here; anything derived from them must be sanitized and pass the guard.
- Never weaken `tools/guard/allow.yaml` to make a commit pass. Inline `guard:allow` is for genuinely public values only, with a reason.
- Never commit with `--no-verify`. Never push, create a remote, or publish without the owner's explicit approval.
- Do not name the owner's employer anywhere.

## Commands
Node >= 24 (`.nvmrc`); TypeScript runs directly via Node type stripping (no build step; `.ts` import extensions, erasable syntax only).

```sh
npm install
npm run setup -- <path-to-private-site-repo>   # once per clone: hooks + site dir
npm test                                       # all tests (node:test)
node --test tools/guard/scan.test.ts           # one test file
npm run typecheck
npm run guard -- --files | --staged | --history [--show]
npm run guard -- add-secret <id>               # interactive; stores only a SHA-256 in the private denylist
```

## Leak guard (`tools/guard`)
- **Synthetic-only check:** IPv4, MAC, e-mail and private-TLD hostnames must be on the public allowlist. Needs no private data, so it also runs in CI with `GUARD_NO_DENYLIST=1`.
- **Denylist check:** regexes and secret hashes from the private site repo. Cannot be overridden inline.
- **Hooks** (`tools/hooks`, enabled by setup): pre-commit scans staged files; pre-push scans the files, paths and messages of every commit the destination remote does not already have. Both also run gitleaks and fail closed if the denylist, Node 24 or gitleaks is missing.
- Output masks values. `--show` reveals them; use it only locally, never in logs.
