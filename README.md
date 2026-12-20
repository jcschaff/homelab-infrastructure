# homelab-infrastructure

In early 2026 I built a small datacenter at home: a used Dell R740xd, a Juniper firewall and switch, and Proxmox, with a self-hosted AI platform and sandboxed VMs for AI coding agents on top. I wanted three things from it: hands-on networking, room for large network emulations, and a place to run AI workloads I fully understood.

By summer the lab was doing little, and in October I powered it down. In December I reconstructed its automation for publication and validated it on the same hardware: I rebuilt everything beside the original VMs, tested it, and tore it down again. This repository is the result. It has the code, the decisions behind it, what went wrong, and what working this way taught me.

> **About authorship.** This project was developed using Claude Code as an engineering collaborator. During the original development, I established the requirements, designed the architecture, directed implementation, investigated problems, and operated the physical infrastructure. Claude (Opus 4.6 and 4.7) generated most of the implementation code through an iterative process of direction, experimentation, review, and correction.
>
> Several months later, I used Opus 5.5 to reconstruct the private repository for publication, preserving the original design while removing site-specific information, improving the documentation, and validating the reconstructed implementation against the original hardware. This second phase required considerably less intervention, benefiting from both a more capable model and an established architecture, implementation, and engineering record.
>
> Claude also assisted in preparing this documentation. The engineering decisions and responsibility for what is published are mine. [docs/methodology.md](docs/methodology.md) describes the collaboration in more detail.

![The lab in its 18U open-frame rack: the EX2300-C switch and SRX340 firewall above the R740xd, with the UPS on the floor](docs/images/rack.jpg)

## The system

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

- **Hardware:** a Dell PowerEdge R740xd (2 × Xeon Gold 6148, 128 GB, PERC hardware RAID), a Juniper SRX340 and EX2300-C-12P, and a UPS. The server and network gear were bought used.
- **Virtualization:** Proxmox VE on one node, with VMs cloned from a cloud-init template.
- **AI platform:** Docker Compose. An LLM gateway (LiteLLM) sends each request to local CPU inference, to larger models on a laptop, or to a cloud model, and every call is traced in Langfuse. There's a chat UI on top.
- **Agent VMs:** Pulumi creates and destroys them. Each joins my tailnet with its own single-use key and accepts SSH only over Tailscale.
- **Provisioning:** Pulumi in TypeScript, after a short spell with Terraform.

More in [docs/architecture.md](docs/architecture.md).

## What I found
- **The reconstruction works on the real hardware.** In December the code created a template, a lab VM running the AI platform, and an agent VM, next to the originals. Then it removed them, leaving the server exactly as I found it. The run turned up eight defects, four of them in the original 2026 code ([docs/validation.md](docs/validation.md)).
- **The bigger model was the faster one.** A 30B mixture-of-experts model generated about 5 tokens/s on this server, nearly twice the speed of a 7B dense model. Generation is limited by memory bandwidth, and the server has only one of six memory channels populated per CPU. That is very likely the main bottleneck, though I didn't measure bandwidth directly ([details](docs/validation.md#cpu-inference)).
- **Trusting it with sensitive data was further off than it looked.** [docs/sensitive-data-readiness.md](docs/sensitive-data-readiness.md) lists what would have had to change first.
- **AI changed what I learned, not just how fast I built.** [docs/methodology.md](docs/methodology.md).

## Limits
- **Not a maintained project.** It's a case study of one system, and the lab is powered down.
- **Not fully reproducible from public sources.** The AI platform's images are pinned to what ran in 2026. The two MinIO images can no longer be pulled publicly, so the validation used copies saved on the original VM. Rebuilding from scratch today means replacing MinIO.
- **Not everything was re-run.** `ops/lab-startup.sh` hasn't been tested on the hardware yet. The network configuration is a record of what ran; this code doesn't manage it.

## Repository layout
The code I rebuilt and ran against the hardware in December:

| Directory | Content |
|---|---|
| `provisioning/template` | cloud-init VM template on Proxmox |
| `provisioning/lab-vms` | persistent lab VMs (Pulumi) |
| `provisioning/agent-vms` | disposable AI-coding VMs on Tailscale (Pulumi) |
| `ai-platform` | the AI stack (Compose), its scripts, and two example clients |
| `ops` | connect to, start, stop and capture the lab from a Mac |
| `config`, `tools/site` | the site configuration schema, a synthetic example, the DNS generator |
| `tools/guard`, `tools/hooks` | the leak guard and git hooks |

The rest is documented but not re-run: the network configuration (`network/`, sanitized), storage and iDRAC bring-up, the emulation VMs, and the Terraform phase. I kept changes to the original code to a minimum: parameterization, version pinning, defect fixes, and four security corrections. [docs/reconstruction-changes.md](docs/reconstruction-changes.md) lists each one with its reason.

## Publishing it safely
Getting infrastructure code into public view without leaking the real deployment turned out to be a project of its own:
- **Real values live in a separate private repository:** addresses, hostnames, credentials and Pulumi state. The code finds it through `HOMELAB_SITE_DIR` or `git config homelab.siteDir`.
- **Everything here uses synthetic values:** `lab.example`, `172.30.0.0/16` and the RFC 5737 ranges.
- **A leak guard (`tools/guard`) enforces this** in git hooks and CI:
  - every IPv4 address, MAC, e-mail address and private hostname it finds must be on an allowlist of synthetic values;
  - files, paths and commit messages are checked against a private denylist;
  - gitleaks looks for secrets;
  - images must carry no metadata.

  It's pattern-based (it doesn't handle IPv6, for one), so it backs up a manual review rather than replacing it.

## Documentation
| Document | Content |
|---|---|
| [docs/history.md](docs/history.md) | How the lab came about, what I used it for, and what it cost |
| [docs/architecture.md](docs/architecture.md) | Hardware, network, storage, the AI platform and agent VMs as built |
| [docs/decisions/](docs/decisions/README.md) | Eleven decision records, written in hindsight, with how much of each rationale is known |
| [docs/methodology.md](docs/methodology.md) | How I worked with AI, and what it did to my learning |
| [docs/lessons.md](docs/lessons.md) | What went wrong, what surprised me, and what I never got to |
| [docs/sensitive-data-readiness.md](docs/sensitive-data-readiness.md) | The gap between this lab and one I'd trust with sensitive data |
| [docs/validation.md](docs/validation.md) | The December validation: results, defects, power and inference measurements |
| [docs/runbooks/](docs/runbooks/README.md) | Procedures as I ran them on the hardware |
| [network/](network/README.md) | The firewall and switch configurations, sanitized |
| [docs/reconstruction-changes.md](docs/reconstruction-changes.md) | Every change from the original code, and why |

The reference documents (architecture, decisions, lessons, validation) label each fact by its source: a record from the time, the hardware in December, my recollection, or inference.

## Reusing parts of it
The code is written for this lab, but a few pieces stand on their own:
- **The leak guard and hooks,** for any repository that has to stay free of private values. You'll need a denylist of your own.
- **The site-configuration pattern:** one typed, validated file of real values, kept outside the public repository and read by every tool.
- **The agent-VM program:** Proxmox VMs that join a tailnet with single-use keys and accept SSH only over Tailscale.
- **The AI platform,** once MinIO is replaced or you have its images.

You'll need Node 24, plus the Pulumi CLI, Docker and gitleaks where used:

```sh
npm install
npm run setup -- <path-to-private-site-repo>   # git hooks and the site directory
npm test && npm run typecheck
node tools/site/cli.ts validate --example      # check the synthetic example
```

The private site repository holds `site.yaml` (shaped like `config/examples/site.example.yaml`), the Pulumi state and encrypted stack configuration, and the denylist. Run Pulumi only through `tools/pulumi`; the [runbooks](docs/runbooks/README.md) walk through the whole sequence.

## License
MIT, for the code and the documentation. See [LICENSE](LICENSE).
