# homelab-infrastructure

A retrospective engineering record of a single-node homelab. It was built and run from February to October 2026, then paused: powered down to save electricity, after several months without use. Parts of its automation were rebuilt in December 2026 and validated against the same hardware.

This is not a template or a maintained project. It documents one real system: what was built, why, what worked, and what did not.

**Status:** work in progress, not yet published. Validated on the hardware on 2026-12-19 (see [docs/validation.md](docs/validation.md)).

## How this repository came about
- The original work lived in private repositories that contain real addresses, credentials and personal context. They stay private.
- This repository was reconstructed from them in December 2026. Its git history is the reconstruction's own history, not the original development history, and nothing in it is backdated.
- The original work and the reconstruction were both done with an AI coding assistant. How that affected the work is part of the record ([docs/methodology.md](docs/methodology.md)).
- Every claim in the documentation carries an evidence label: verified in a record from the time, verified on the hardware in December, recalled by the owner, inferred, or unknown.

## The system
- **Hardware:**
  - Dell PowerEdge R740xd (2 × Xeon Gold 6148, 128 GB, PERC hardware RAID);
  - Juniper SRX340 firewall and EX2300-C switch;
  - a UPS.

  The server and network equipment were bought used.
- **Virtualization:** Proxmox VE 9.1 on a single node, with VMs created from a cloud-init template.
- **Workloads:**
  - an AI platform on Docker Compose: LLM gateway, LLM observability, local CPU inference, chat UI;
  - disposable VMs for AI coding agents, reachable only over Tailscale;
  - a network-emulation VM.
- **Provisioning:** Pulumi in TypeScript (earlier: by hand, then Terraform).

## Two tiers
**Operational:** rebuilt, parameterized, and run against the hardware in December 2026:

| Directory | Content |
|---|---|
| `provisioning/template` | cloud-init VM template on Proxmox |
| `provisioning/lab-vms` | persistent lab VMs (Pulumi) |
| `provisioning/agent-vms` | disposable AI-coding VMs on Tailscale (Pulumi) |
| `ai-platform` | the AI stack (Compose), its scripts, and two example clients |
| `ops` | connect to, start, stop and capture the lab from a Mac |
| `config` | the site configuration schema and a synthetic example |

**Historical record:** documented, not re-validated: network configuration, storage and iDRAC bring-up, the emulation VMs, and the Terraform phase.

Changes made while rebuilding are limited to parameterization, version pinning, defect fixes and four small security corrections. Each is listed in [docs/reconstruction-changes.md](docs/reconstruction-changes.md).

## Public code, private configuration
No real deployment values are in this repository:
- Real addresses, hostnames, credentials and state live in a separate private repository, which the code finds through `HOMELAB_SITE_DIR` or `git config homelab.siteDir`.
- Examples and tests use synthetic values only: `lab.example`, `172.30.0.0/16`, the RFC 5737 ranges.
- A leak guard (`tools/guard`) checks this in git hooks and CI:
  - every IPv4 address, MAC address, e-mail address and private-TLD hostname it recognizes must be on a public allowlist of synthetic values;
  - files, paths and commit messages are compared with a private denylist (patterns and hashed secrets);
  - gitleaks looks for secrets;
  - images must carry no metadata.

  It is pattern-based. It does not understand IPv6, and it cannot recognize a private value written in a form it doesn't know. It is a safety net under a manual review, not a guarantee.

## Documentation
| Document | Content |
|---|---|
| [docs/history.md](docs/history.md) | Goals, timeline and phases, February–December 2026 |
| [docs/architecture.md](docs/architecture.md) | Hardware, network, virtualization, storage, the AI platform and agent VMs as built |
| [docs/decisions/](docs/decisions/README.md) | Ten retrospective decision records, each with how much of its rationale is known |
| [docs/lessons.md](docs/lessons.md) | Dated incidents, hindsight findings, and what was planned but never done |
| [docs/sensitive-data-readiness.md](docs/sensitive-data-readiness.md) | What would have had to change before trusting the lab with sensitive data |
| [docs/methodology.md](docs/methodology.md) | How AI assistants were used to build the lab and to reconstruct it |
| [docs/runbooks/](docs/runbooks/README.md) | Procedures as carried out on the hardware: power up and down, lab VM and AI platform, agent VM |
| [network/](network/README.md) | Sanitized SRX and EX configurations, and how they were sanitized |
| [docs/validation.md](docs/validation.md) | What was validated on the hardware; defects found; power and inference measurements |
| [docs/reconstruction-changes.md](docs/reconstruction-changes.md) | Every change from the original code, with the reason |

Pending: the owner's final wording of his paragraph in the methodology (a draft is in place).

## Using the code
Requirements: Node 24, plus the Pulumi CLI, Docker and gitleaks where used.

```sh
npm install
npm run setup -- <path-to-private-site-repo>   # git hooks and the site directory
npm test && npm run typecheck
node tools/site/cli.ts validate --example      # check the synthetic example
```

The private site repository holds `site.yaml` (see `config/examples/site.example.yaml`), Pulumi state and encrypted stack configuration, and the denylist. Run Pulumi only through `tools/pulumi`.

## License
MIT, for the code and the documentation. See [LICENSE](LICENSE).
