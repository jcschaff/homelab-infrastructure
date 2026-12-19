# Reconstruction changes

The operational code in this repo is ported from the original private repositories (2026-04/05). Only four kinds of change are allowed:
- **P:** parameterization;
- **V:** version pinning;
- **D:** fixes for defects;
- **S:** small security corrections.

Everything else is kept as it was, including known limitations. Each change is listed here, original → change → reason.

Status of the whole list: **not yet validated on the hardware** (planned for the validation session).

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
| D? | SRX MAC compared as a substring of `arp -a` output, written in arp's zero-stripped form | MACs normalized on both sides before comparing; `--find-only` mode added for diagnosis | Robust against the format; **suspected, not a confirmed bug** |
| D? | Startup re-read the SRX WAN address by grepping `netstat -rn` for the full CIDR | Uses the address lab-connect already found | macOS may print the route in abbreviated form (`172.30.100/24` style), which would make startup stop with "SRX not responding". **Suspected; check at validation** |
| P | Reconstruction lab VMs did not exist | Included in the ping and shutdown lists (from `lab_vms`) | They are new VMs on the same host |
| — | Two serial-console scripts | One `console.sh srx\|ex`; driver notes kept | Same commands |
| — | Shutdown order, timings, prompts, iDRAC password via `SSHPASS` | Unchanged | |
