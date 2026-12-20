# Validation

What was checked on the real hardware, when, and with what result. The lab was powered up for one evening (2026-12-19, local time), in two sessions:

1. **Capture and measure.** Read-only: device configurations, logs, VM and storage state, power and inference measurements. Nothing was changed.
2. **Create, validate, destroy.** The code in this repository was run against the server, beside the original VMs, which were protected by configuration and left untouched. Everything it created was then destroyed.

At the end the server was back in exactly the state captured in session 1 (same VMs, disks and snippets). The raw captures, logs and run sheets are kept in the private site repository; this page summarizes them.

## Result summary

| Component | Validated | Result |
|---|---|---|
| Cloud-init template script (`provisioning/template`) | Created a new template beside the original from the cloud image already on the host | Works after one fix (D1) |
| Lab VM program (`provisioning/lab-vms`) | Created a 16-vCPU, 32 GB VM from the template | Works. This path was never exercised by the original, which only imported a hand-made VM |
| AI platform (`ai-platform`) | Deployed on that VM, with image versions pinned to what ran in April | All 10 services healthy. A chat request went through the reverse proxy, gateway and local model |
| The four security corrections | Checked on the deployed stack | All four hold (see below) |
| Clients (`ai-platform/clients`) | Both run from a laptop against the new stack | Both work; mcp-agent after a fix (D3) |
| Agent VM program (`provisioning/agent-vms`) | Created a VM, which joined the tailnet with its own single-use key | Works. SSH over Tailscale succeeds; SSH on the management address times out, as designed |
| `ops/lab-connect.sh` | Found the firewall and set the route | Works after a fix (D4). The cold-start case (empty ARP cache) is not yet proven |
| `ops/lab-shutdown.sh` | Full graceful shutdown: VMs, hypervisor, switch, firewall | Works; one misleading message (D6, since fixed) |
| `ops/capture.sh` | All read-only captures | Works after two fixes (D7, D8) |
| `pulumi destroy`, both programs | Removed everything created | Works. As documented, the agent VM leaves an offline device entry in the tailnet, deleted by hand |
| `ops/lab-startup.sh` | **Not run** | Deferred to the next power-up |

Timings:

| Operation | Time |
|---|---|
| Lab VM created (full clone, resize to 100 GB, start) | 3 min 42 s |
| Lab VM first-boot setup (packages, Docker) | about 2 min more |
| Agent VM created | 4 min 2 s |
| Agent VM joined the tailnet / setup finished | +1 min / +2 min |
| Both stacks destroyed | 9 s and 22 s |
| Server power button to hypervisor answering | 2 min 30 s |

## Defects found
These are listed in [reconstruction-changes.md](reconstruction-changes.md) with the fix for each.

| # | Where | Origin | Finding |
|---|---|---|---|
| D1 | Template runner | Reconstruction | `ssh` joins its arguments into one command line, so the list of protected VM IDs was split. It failed safely: the script refused to run |
| D2 | AI platform | Reconstruction | The stack would not start without a remote Ollama address. Made optional |
| D3 | mcp-agent | **Original** | The MCP library starts tool servers with a minimal environment, so the web-search server never got its API key, exited, and took the agent down before its first request. Same library versions as the original |
| D4 | lab-connect | **Original** | The firewall was found by broadcast-pinging the local /24, but Junos does not answer broadcast pings, so the firewall stayed out of the ARP table. The /24 assumption also missed a larger home network. Replaced by a unicast sweep of the configured home network (about 8 s for a /22) |
| D5 | lab-startup | **Original** | macOS prints the lab route in abbreviated form (`10/24` style), so the original check for the full CIDR could never match. The script would always have stopped after a successful connect. The port avoids the check |
| D6 | lab-shutdown | Original | A failed iDRAC login was reported as "unreachable". Harmless (the hypervisor shutdown powers the server off), but misleading. Fixed afterwards; the fix is not yet run on the hardware |
| D7 | capture.sh | Reconstruction | The SSH control-socket path exceeded macOS's 104-byte limit |
| D8 | capture.sh | Reconstruction | The compose-directory lookup picked a label-less leftover container |

Two other suspicions were settled:
- **The firewall's MAC address** was written in the original script in the form macOS `arp` prints (leading zeros dropped). That matched, so it was not a bug in practice. As a substring, though, it would also have matched the firewall's other interface address. The port compares normalized addresses.
- **Bootstrap waiting on unpublished ports** was confirmed: the original VM publishes neither port. The port's bootstrap waits for the stack's own health checks and worked first time.

## Security corrections, checked on the deployed stack
1. **Postgres is not published.** Only the reverse proxy's port is.
2. **No default credentials.** Every secret in `.env` was generated at bootstrap; no placeholder value remained.
3. **No cloud fallback for local model names.** With the remote Ollama address empty, a request for a remote model returned a connection error. It was not routed to a cloud model.
4. **SSH host keys are checked.** Scripts use `accept-new`. New hosts were recorded on first contact, and a changed key would stop the script.

## What ran in April matches this repository
The AI stack's files on the original VM were compared with the original repository by hash:
- 11 of 12 files are byte-identical to its final commit (2026-04-26).
- The exception is `deploy.sh`: the VM has an earlier revision.

The stack directory on the VM is not a git checkout, so the stack was deployed by copying files. The git-based deploy script was written but not used there.

The image versions pinned in `compose.yaml` are the ones that ran, read from the original VM. Nine of the eleven can still be pulled from public registries. **The two MinIO images cannot:** Docker Hub no longer serves the repository, and the alternative registry refuses anonymous pulls. For validation they were copied from the original VM. Rebuilding this stack from public sources alone is therefore no longer possible without replacing MinIO.

## Hardware findings

**Memory population.** The server has two 64 GB DIMMs, one per CPU socket. Each Xeon Gold 6148 has six memory channels, so five of six were empty on each socket [H]. This is the most likely main reason for the low CPU inference speed below [I].

**Drive health.** All working drives report healthy, with no predicted failures. The boot M.2 pair has 99 % of its rated write endurance left. The only failed drive is the one that was dead on arrival in April [H].

**Power events.** The iDRAC Lifecycle log (March to December) records every loss of AC power. These match known events: setup, the April move, the 05-22 UPS installation, and the December power-up. There is no AC loss on the Tuesdays the log covers [H]. See [history.md](history.md) for the gap in mid-May.

**Uptime.** From 05-23 to 10-30, about 160 days, without a restart [H].

**Settings found.** The BIOS AC Power Recovery was set to "Last" [H]. The switch has no NTP and its clock resets to 2020 at every boot, so its log timestamps are meaningless [H].

## Measurements

### Power
Read from the UPS display (total for everything on it, coarse) and, for the server alone, from the iDRAC power-supply input sensors.

| State | Server (PSU input) | Total at UPS |
|---|---|---|
| Firewall only | – | 30 W |
| Firewall + switch, server off (iDRAC on standby) | 16 W | 65 W |
| Idle: original VMs running, AI stack up | 215–225 W | 280 W |
| CPU inference, 16 vCPUs busy (qwen2.5:7b) | 345 W | 395 W |
| Idle, with the reconstructed VMs also running | – | about 300 W |
| CPU inference, 16 vCPUs busy (Qwen3-30B-A3B) | – | 414 W |

The firewall and switch together draw about 50 W. At idle the lab used roughly 2,450 kWh a year, which is why the unused lab was paused in October.

### CPU inference
Ollama on a 16-vCPU VM, Q4_K_M models, a prompt of one sentence, about 800–1,200 generated tokens.

| Model | Generation (tokens/s) | Prompt processing (tokens/s) |
|---|---|---|
| Qwen3-30B-A3B (mixture of experts, about 3B active) | **5.02 and 4.97** | 128 (warm) |
| qwen2.5:7b (dense), reconstructed VM | 2.80 | 99 (warm) |
| qwen2.5:7b (dense), original VM | 2.30–2.64 | 102–111 (warm) |

The Qwen3 figures **reproduce the 5.07 tokens/s measured on 2026-04-29**. The Ollama image was the one found on the original VM, built 2026-04-04, so very likely the version used then [I].

Generation is bound by memory bandwidth. Each token reads the active weights once:
- about 4.7 GB for the dense 7B model;
- about 1.8 GB for the mixture-of-experts model.

That explains why the "larger" model is about twice as fast, and why both are slow on this server. With one memory channel per socket, and a VM spread over both sockets, the effective bandwidth was about 10–12 GB/s [I]. Prompt processing is compute-bound and much less affected.

Two measurement notes:
- Ollama 0.20.2 refused the 18 GB model on the 32 GB VM at first. It checks *free* memory and ignores the page cache left by the downloads. Dropping the cache fixed it.
- One qwen2.5:7b run overlapped briefly with another model load. The table uses the clean run.

## Checked offline
- **The DNS record generator** (2026-12-20). With the real `site.yaml`, it reproduces the DNS-proxy lines of the captured SRX configuration, apart from the deliberate move of the AI-platform aliases to the reconstruction VM (see [network/README.md](../network/README.md)).

## Not validated
- `ops/lab-startup.sh`, `lab-connect` from a cold ARP cache, and the corrected iDRAC step of `lab-shutdown` (D6): next power-up.
- Langfuse tracing on the new stack. It needs an account created in the UI, which was skipped.
- The network configuration is documented, not managed by this repository, so there is nothing to validate there beyond the captures.
