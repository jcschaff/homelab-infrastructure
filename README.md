# homelab-infrastructure

I built a small private computing environment in 2026 from used enterprise hardware: a Dell R740xd server, a Juniper firewall and switch, Proxmox, infrastructure as code, a self-hosted AI platform, and isolated VMs for AI coding agents. I built most of it with an AI coding assistant. In December 2026 I reconstructed the automation in this repository and validated it against the same hardware.

This repository is the engineering record of that work:
- the code;
- the architecture and the decisions behind it;
- runbooks;
- what went wrong;
- measurements;
- an account of how AI assistance shaped the work, and what it did to my learning.

![The lab in its 18U open-frame rack: the EX2300-C switch and SRX340 firewall above the R740xd, with the UPS on the floor](docs/images/rack.jpg)

**Status:** a retrospective case study, not a maintained project. The lab ran from March to October 2026. I then paused it, powering it down to save electricity after several months without use. The hardware is intact and was powered up again on 2026-12-19 for validation ([docs/validation.md](docs/validation.md)).

## Overview

```mermaid
flowchart LR
  subgraph mac["My Mac"]
    code["This repository<br/>(code, synthetic example)"]
    site["Private site repository<br/>(real values, Pulumi state)"]
    tools["ops/ scripts, tools/pulumi"]
  end
  subgraph lab["Lab, behind the home router"]
    srx["SRX340<br/>firewall, NAT, DNS"] --> ex["EX2300-C<br/>switch"]
    ex --> pve["Proxmox VE on the R740xd"]
    pve --> labvm["Lab VMs<br/>AI platform, emulation"]
    pve --> agent["Disposable agent VMs"]
  end
  code --> tools
  site --> tools
  tools -- "static route via the SRX" --> srx
  tools -- "Proxmox API" --> pve
  agent -. "SSH only over Tailscale" .- mac
  labvm -- "cloud models" --> internet(("Internet"))
```

- **Hardware:**
  - Dell PowerEdge R740xd (2 × Xeon Gold 6148, 128 GB, PERC hardware RAID);
  - Juniper SRX340 and EX2300-C-12P;
  - a UPS.

  The server and network equipment were bought used.
- **Virtualization:** Proxmox VE 9.1 on one node; VMs from a cloud-init template.
- **AI platform:** Docker Compose. An LLM gateway (LiteLLM) routes requests to local CPU inference, to larger models on a laptop, or to cloud models. Every call is traced in Langfuse. There is also a chat UI.
- **Agent VMs:** created and destroyed with Pulumi. Each joins the tailnet with its own single-use key and accepts SSH only over Tailscale.
- **Provisioning:** Pulumi in TypeScript (earlier: by hand, then Terraform).

Details: [docs/architecture.md](docs/architecture.md).

## What I did, and what the AI did
Claude Code wrote nearly all of the code and most of the documentation, in 2026 and again in this reconstruction.

My part:
- I set the goals, chose and installed the hardware, and made the architectural decisions;
- I directed the implementation and reviewed it, challenged the assistant's claims, and required corrections;
- I operated the equipment and carried out the validation on the hardware.

How that worked, what it was good and bad at, and what it meant for learning are in [docs/methodology.md](docs/methodology.md). The documentation was drafted by Claude from the records and reviewed by me. Claims are labelled by their evidence: verified in a record from the time, verified on the hardware, recalled by me, inferred, or unknown.

## Findings worth a look
- **Validated on the real hardware.** In December the reconstructed code created a template, a lab VM with the AI platform, and an agent VM, beside the original VMs. Everything was then destroyed, leaving the server exactly as it was found. Eight defects surfaced, four of them in the original code ([docs/validation.md](docs/validation.md)).
- **A larger model ran faster.** On this server, a 30B mixture-of-experts model generated about 5 tokens/s, and a 7B dense model about 2.8. Token generation is bound by memory bandwidth, and the server turned out to have one memory channel populated per CPU socket, out of six. That is the most likely main limit, but it is an inference: bandwidth was not measured directly ([docs/validation.md](docs/validation.md#cpu-inference)).
- **The gap to sensitive data.** The lab was meant to become a place I understood well enough to trust with sensitive data. [docs/sensitive-data-readiness.md](docs/sensitive-data-readiness.md) lists what would have had to change first.

## Reproducibility
- **Validated, not fully reproducible from public sources.** The AI platform's images are pinned to the versions that ran in 2026. Two of them (MinIO) can no longer be pulled from public registries, so the validation used copies preserved on the original VM. Rebuilding the stack from scratch today means replacing MinIO.
- `ops/lab-startup.sh` has not yet been run on the hardware.
- The network configuration is a record of what ran, not managed by this code.

## Repository layout
**Operational:** rebuilt, parameterized, and run against the hardware in December 2026:

| Directory | Content |
|---|---|
| `provisioning/template` | cloud-init VM template on Proxmox |
| `provisioning/lab-vms` | persistent lab VMs (Pulumi) |
| `provisioning/agent-vms` | disposable AI-coding VMs on Tailscale (Pulumi) |
| `ai-platform` | the AI stack (Compose), its scripts, and two example clients |
| `ops` | connect to, start, stop and capture the lab from a Mac |
| `config`, `tools/site` | the site configuration schema, a synthetic example, the DNS generator |
| `tools/guard`, `tools/hooks` | the leak guard and git hooks |

**Historical record:** documented, not re-validated:
- the network configuration (`network/`, sanitized);
- storage and iDRAC bring-up;
- the emulation VMs;
- the Terraform phase.

Changes from the original code are limited to parameterization, version pinning, defect fixes and four security corrections. Each is listed with its reason in [docs/reconstruction-changes.md](docs/reconstruction-changes.md).

## Public code, private configuration
Publishing infrastructure code safely turned out to be an engineering problem of its own:
- **Real values stay out of this repository.** Addresses, hostnames, credentials and state live in a separate private repository, which the code finds through `HOMELAB_SITE_DIR` or `git config homelab.siteDir`.
- **Examples and tests use synthetic values only:** `lab.example`, `172.30.0.0/16`, the RFC 5737 ranges.
- **A leak guard (`tools/guard`) checks this** in git hooks and CI:
  - every IPv4 address, MAC address, e-mail address and private-TLD hostname it recognizes must be on a public allowlist of synthetic values;
  - files, paths and commit messages are compared with a private denylist (patterns and hashed secrets);
  - gitleaks looks for secrets;
  - images must carry no metadata.

  The guard is pattern-based. It does not understand IPv6, and it cannot recognize a private value written in a form it doesn't know. It is a safety net under a manual review, not a guarantee.

## Documentation
| Document | Content |
|---|---|
| [docs/history.md](docs/history.md) | Goals, timeline and phases, February–December 2026; cost as proportions |
| [docs/architecture.md](docs/architecture.md) | Hardware, network, virtualization, storage, the AI platform and agent VMs as built |
| [docs/decisions/](docs/decisions/README.md) | Ten retrospective decision records, each with how much of its rationale is known |
| [docs/validation.md](docs/validation.md) | What was validated on the hardware; defects found; power and inference measurements |
| [docs/lessons.md](docs/lessons.md) | Dated incidents, hindsight findings, and what was planned but never done |
| [docs/sensitive-data-readiness.md](docs/sensitive-data-readiness.md) | What would have had to change before trusting the lab with sensitive data |
| [docs/methodology.md](docs/methodology.md) | How AI assistants were used to build the lab and to reconstruct it |
| [docs/runbooks/](docs/runbooks/README.md) | Procedures as carried out on the hardware |
| [network/](network/README.md) | Sanitized SRX and EX configurations |
| [docs/reconstruction-changes.md](docs/reconstruction-changes.md) | Every change from the original code, with the reason |

## Reusing parts of it
The code is written for this lab, but some pieces stand on their own:
- **The leak guard and hooks** (`tools/guard`, `tools/hooks`), for any repository that must stay free of private values. It needs a private denylist of your own.
- **The site-configuration pattern** (`config/`, `tools/site`): one typed, validated file of real values, kept outside the public repository and read by every tool.
- **The agent-VM program** (`provisioning/agent-vms`): Proxmox VMs that join a tailnet with single-use keys and accept SSH only over Tailscale.
- **The AI platform** (`ai-platform`), once MinIO is replaced or its images are available to you.

Requirements: Node 24, plus the Pulumi CLI, Docker and gitleaks where used.

```sh
npm install
npm run setup -- <path-to-private-site-repo>   # git hooks and the site directory
npm test && npm run typecheck
node tools/site/cli.ts validate --example      # check the synthetic example
```

The private site repository holds:
- `site.yaml` (see `config/examples/site.example.yaml`);
- Pulumi state and encrypted stack configuration;
- the denylist.

Run Pulumi only through `tools/pulumi`. The [runbooks](docs/runbooks/README.md) show the full sequence.

## License
MIT, for the code and the documentation. See [LICENSE](LICENSE).
