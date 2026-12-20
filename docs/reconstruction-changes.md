# Reconstruction changes

The operational code in this repo is ported from the original private repositories (2026-04/05). Only four kinds of change are allowed:
- **P:** parameterization;
- **V:** version pinning;
- **D:** fixes for defects;
- **S:** small security corrections.

Everything else is kept as it was, including known limitations. Each change is listed here, original → change → reason.

Status: validated on the hardware on 2026-12-19, except where a row says otherwise. Results are in [validation.md](validation.md).

## Repository-wide
| Kind | Original | Change | Reason |
|---|---|---|---|
| P | Values hard-coded or as per-stack defaults in each program and script | One validated `site.yaml` in a private repo (`config/site.ts`); public example with synthetic values | Public/private split |
| P | — | `proxmox.protected`: original VMIDs and IPs that no tool may use | Lets the reconstruction run beside the untouched originals |
| P | Pulumi local backend `~/.pulumi`, config in `Pulumi.<stack>.yaml`, run with `pulumi` directly | `tools/pulumi` wrapper: state and stack config in the private repo, backend set per command | Public/private split; no global Pulumi changes |
| S | Empty Pulumi passphrase (deliberate trade-off at the time) | Real passphrase from the macOS Keychain | State and stack config now live in a git repository |
| V | `^` version ranges; TypeScript compiled by Pulumi's ts-node | Exact versions: @pulumi/pulumi 3.230.0, pulumi-proxmoxve 8.1.0, @pulumi/tailscale 0.18.0 (the versions the originals resolved to); Node 24 runs TypeScript directly | Reproducibility |

## Cloud-init template (`provisioning/template`)
| Kind | Original | Change | Reason |
|---|---|---|---|
| P | VMID 9000, name, storage, bridge, image hard-coded | Arguments; `run.sh` passes them from `site.yaml` over SSH | Public/private split; reconstruction uses a new VMID beside the original template |
| S | — | Refuses a protected VMID | Originals untouched |
| — | Image URL `noble/current` (unpinned) | Unchanged; set in `site.yaml`, so a dated image directory can be pinned there | Pinning a cloud image is a site decision |

## Lab VMs (`provisioning/lab-vms`)
| Kind | Original | Change | Reason |
|---|---|---|---|
| P | One VM (ailab, VMID 102) hard-coded | VMs from `site.yaml` `lab_vms` | Public/private split |
| D | `clone` block commented out: the VM was created by hand and imported, so the program could not create a VM | Clone from the template enabled; import-only `pathInDatastore` removed | The original program never created a VM; the reconstruction validates that path |
| D | No cdrom setting (ignored as drift) | `cdrom.fileId: "none"`, as in the original agent-VM project | The provider default makes QEMU refuse to start a new clone (found 2026-05 in the original agent-VM work) |
| D | `agent.enabled` set, but no guest agent installed by cloud-init | `qemu-guest-agent` installed and started | Same lesson as the original agent-VM project: Proxmox expects the agent |
| P | Provider configured through stack config | Explicit provider; endpoint from `site.yaml`, token from encrypted config | Public/private split |
| — | Console password written in plain text into the Proxmox snippet | **Kept** (known limitation) | Original behavior. Planned fix, not yet done: SSH-key-only access |

## Disposable agent VMs (`provisioning/agent-vms`)
| Kind | Original | Change | Reason |
|---|---|---|---|
| P | Per-stack defaults in code (subnet, gateway, DNS, domain, VMIDs, node, tag) | From `site.yaml` `agent_vms` and network | Public/private split |
| P | Tailscale OAuth client in provider stack config | Explicit provider; client ID and secret from stack config | Same values, explicit wiring |
| — | Cloud-init (two-phase UFW, Tailscale before SSH rule, guest agent, tool installs) | **Unchanged** (file copied as is) | |
| — | Tool installs unpinned (get.docker.com, latest Claude Code, OpenCode, Aider) | **Unchanged** | These VMs are meant to carry current tools; the coding CLIs update themselves. Considered and kept. |

## Lab operations scripts (`ops/`)
| Kind | Original | Change | Reason |
|---|---|---|---|
| P | Addresses, domain, users, MAC, consoles hard-coded | From `site.yaml` via `site env` (`ops/lib.sh`); host lists drive the ping, shutdown and access lists | Public/private split |
| S | `StrictHostKeyChecking=no` | `StrictHostKeyChecking=accept-new` (accept a first key, refuse a changed one) | Agreed security correction |
| D | SRX MAC compared as a substring of `arp -a` output, written in arp's zero-stripped form | MACs normalized on both sides before comparing; `--find-only` mode added for diagnosis | **Settled in validation:** macOS `arp` does print the MAC zero-stripped, so the original literal matched; it was **not** the cause of a failure. Latent flaw: as a substring, the literal also matches the SRX's other interface MAC (last octet `0f`, a DHCP client on another port), which would match if that port were ever on the home LAN. Normalized comparison removes the ambiguity |
| D | Startup re-read the SRX WAN address by grepping `netstat -rn` for the full CIDR | Uses the address lab-connect already found | macOS may print the route in abbreviated form (`172.30.100/24` style), which would make startup stop with "SRX not responding". **Confirmed in validation:** macOS printed the route in abbreviated form, so the original grep could never match |
| D | lab-connect found the SRX by broadcast-pinging the local /24, then reading the ARP table | A unicast ping sweep of the home LAN CIDR from `site.yaml` (parallel batches; /20 to /30), then the ARP lookup | **Found in validation:** Junos does not answer broadcast pings, so the SRX stayed out of the ARP table until something sent it a unicast packet. The /24 assumption also missed a larger home LAN. The sweep of a /22 takes about 8 s |
| D | Shutdown reported every failed iDRAC step as "iDRAC unreachable", including a login that could not prompt for the password (seen in validation) | Separate messages for unreachable, no terminal to prompt, and login or command failure; notes that step 2 already powers the server off | The message sent troubleshooting the wrong way. Tested with stubs; not yet on the hardware |
| P | Reconstruction lab VMs did not exist | Included in the ping and shutdown lists (from `lab_vms`) | They are new VMs on the same host |
| — | Two serial-console scripts | One `console.sh srx\|ex`; driver notes kept | Same commands |
| — | Shutdown order, timings, prompts, iDRAC password via `SSHPASS` | Unchanged | |

## AI platform (`ai-platform/`)
Scope: the platform (Compose, configs, scripts) and two of the four original example clients (simple chat, MCP agent). The RAG and tool-agent demos are described in the docs, not ported.

| Kind | Original | Change | Reason |
|---|---|---|---|
| P | Lab domain in the Caddyfile, Langfuse URL, health check and clients | `LAB_DOMAIN` in `.env`; Caddy reads `{$LAB_DOMAIN}` | Public/private split |
| P | Remote Ollama laptop address hard-coded in the LiteLLM config | `REMOTE_OLLAMA_BASE_URL` in `.env` | Public/private split |
| S | Default credential fallbacks: ClickHouse `clickhouse`, MinIO `minioadmin`, clients `sk-ailab-changeme` | Required values (`:?`); bootstrap generates every secret; clients exit without a URL and key | Agreed security correction |
| S | LiteLLM fallbacks route four local-model names to Claude when the laptop is offline | **Removed** | Agreed: a request for a local model must not silently go to a cloud provider |
| S | Postgres published on port 5432 (in both `compose.yaml` and the override) | Not published; `compose.override.example.yaml` to opt in | Agreed security correction |
| D | Bootstrap waited on `localhost:11434` and `localhost:4000`, which are not published, then printed localhost URLs | `docker compose up --wait` (health checks); prints the Caddy hostnames | The wait could never succeed. **Suspected (inferred from the files); check at validation** **Confirmed in validation:** the original VM publishes neither port; the reconstructed bootstrap (`up --wait`) brought the stack up healthy on a new VM |
| D | The two clients read `LITELLM_URL` differently (one expected `/v1`, one appended it) | Both accept the gateway root with or without `/v1` | One variable, one meaning |
| D | Per-client `uv.lock` files out of date (mcp-agent's lock did not match its `pyproject.toml`); the workspace-root lock was the one in use | Workspace of the two clients built from the original root lock; `uv lock` only pruned the packages of the two dropped clients. **No version changed** | Reproduce what ran |
| D | mcp-agent: the Tavily MCP server could not start. MCP launches stdio servers with a minimal environment (`get_default_environment`), so `TAVILY_API_KEY` never reached it; the agent failed with "Connection closed" before any request | The key is passed explicitly to that server (plus the default environment), nothing else | **Found in validation** (2026-12, against the reconstructed stack). The dependency versions are the original lock's, so the original has the same defect [I]. After the fix: a local model (qwen2.5:7b) called the time tool through LiteLLM |
| P | Remote Ollama address hard-coded (original); in the first port, `REMOTE_OLLAMA_BASE_URL` was *required*, so the stack would not start without a remote Ollama | Optional: empty means "no remote Ollama". The four remote models then fail at call time with a connection error; the local models are unaffected, and there is no cloud fallback | **Found in validation.** Tested on the reconstructed VM with the value empty: LiteLLM healthy, a local model answered, a remote model returned a connection error |
| V | Image tags float: `latest`, `main-latest`, `main`, untagged MinIO, major-only tags | **Pinned to the digests that ran on the original VM**, captured read-only in validation (`docker image ls --digests`; RepoDigests confirmed). Tags kept beside the digests for readability | Pin to what ran, not to guessed versions. **Finding:** nine of the eleven digests can still be pulled anonymously. The two MinIO images (`minio/minio`, `minio/mc`) cannot: Docker Hub no longer serves the repository, and quay.io refuses anonymous pulls (checked 2026-12). So the stack as it ran can no longer be rebuilt from public registries alone. The validation loaded them from the original VM. Replacing MinIO is a *proposed* change, not made here |
| — | Deploy script: git pull, then restart containers whose bind-mounted config changed (stale inode after `git pull`) | Unchanged, except paths computed relative to the repository root | |
| — | Model list, Langfuse v3 OTel callback, ClickHouse config, init SQL, health checks | Unchanged | The Claude model IDs are from 2025 and may be retired by validation; if so, updating them is a validation fix |
