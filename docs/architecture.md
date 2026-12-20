# Architecture

The lab as it stood from late April to October 2026. Evidence labels are as in [history.md](history.md). Where this page says [H], the fact was read from the hardware or its configuration in December 2026. The configuration had not changed since April, apart from the BIOS setting noted under Power.

Addresses here are described by role only. The real ones are in the private site repository. The synthetic example in `config/examples/site.example.yaml` has the same shape.

## Physical

```mermaid
flowchart LR
  home["Home router<br/>(home LAN, DHCP)"] -- "access port" --> srx
  subgraph rack["18U open-frame rack, one UPS"]
    srx["SRX340 firewall<br/>WAN: DHCP from home LAN"]
    ex["EX2300-C-12P switch"]
    r740["R740xd server"]
    idrac["iDRAC"]
    srx -- "802.1Q trunk<br/>VLANs 10, 20, 100" --> ex
    ex -- "access, VLAN 100" --> r740
    ex -- "access, VLAN 100" --> idrac
  end
  mac["Laptop (Mac)<br/>on the home LAN"] -. "static route to the<br/>management /24 via the SRX" .-> srx
```

| Device | Details | Evidence |
|---|---|---|
| Dell PowerEdge R740xd | 2 × Xeon Gold 6148 (40 cores, 80 threads); 128 GB as 2 × 64 GB DDR4-2666, one DIMM per socket; PERC H730P; BOSS-S1 (2 × 240 GB M.2, RAID 1, boot); 12 × 3.5" bays; two 750 W PSUs; iDRAC9 | H |
| Juniper SRX340 | Junos 23.4R2-S2 | H |
| Juniper EX2300-C-12P | Junos 18.2R3-S2; fanless. It replaced an EX2300-48P on 04-27 because of noise | H, V |
| UPS | CyberPower CP1500PFCLCD (1500 VA / 1000 W, pure sine), from 05-22 | V, H |
| Laptops | A Mac with 96 GB served large models over the home network. It was not part of the lab otherwise | V, R |

The server's front-panel power and the iDRAC's power log are the authority on whether the host was running. The iDRAC stays up on standby power whenever AC is present [H].

## Network

**Path from the home network.** The SRX's WAN port takes a DHCP address on the home LAN, so the lab sits behind two layers of NAT [H]. A Mac on the home LAN reaches the management network through a static route via that address. `ops/lab-connect.sh` finds the address from the SRX's MAC and adds the route. A resolver file sends the lab domain to the SRX [V].

**SRX** [H]:
- Zones: `untrust` (the WAN port) and `trust` (trunk sub-interfaces for VLANs 10, 20 and 100).
- Source NAT from trust to untrust.
- **Policies are permit-all in every direction, including untrust → trust.** That is what lets the home LAN reach the management network. It is the main reason the lab was not ready for sensitive data (see [sensitive-data-readiness.md](sensitive-data-readiness.md)).
- DNS: the SRX's DNS proxy answers for the lab domain from static entries and forwards everything else. It lives on the firewall so that names keep working when VMs or the hypervisor are down [V].
- Factory-default leftovers were never cleaned up: an unused LTE interface, a DHCP client on a spare port, phone-home and TFTP services. The web UI was reachable from the WAN side [H].

**EX** [H]:
- The trunk to the SRX carries VLANs 10 ("servers"), 20 ("lab-devices") and 100 ("management").
- The server's first onboard port and the iDRAC are access ports on VLAN 100.
- The remaining ports are in the default VLAN.
- No NTP, so the clock resets to 2020 at every boot.

**Only VLAN 100 was ever used** [H]. VLANs 10 and 20 exist on both devices, but nothing is attached to them. VMs share the management network with the hypervisor, the iDRAC and the network devices (see [ADR 0004](decisions/0004-flat-management-network.md)).

## Virtualization and storage

- Proxmox VE 9.1, a single node, UEFI boot from the BOSS mirror [H].
- One Linux bridge on the first onboard port, untagged and **not VLAN-aware**: every VM lands on VLAN 100 [H].
- PERC virtual disks, each presented to Proxmox as plain (thick) LVM [H]:

| Volume | Layout | Usable | Use |
|---|---|---|---|
| SAS-SSD | RAID 5, 4 × 1.92 TB SAS SSD | 5.2 TB | All VM disks |
| HDD-Bulk | RAID 5, 6 × 4 TB HDD | 18.2 TB | Unused |
| SATA-SSD | RAID 0, 1 × 1.92 TB SATA SSD | 1.8 TB | Unused |
| BOSS | RAID 1, 2 × 240 GB M.2 | 224 GB | Hypervisor |

- No backup jobs and no backups [H] (see [ADR 0010](decisions/0010-power-and-backups.md)).

**VMs** [H]:

| VMID | Role | vCPU / RAM / disk | Created by |
|---|---|---|---|
| 100 | containerlab (network emulation) | 4 / 8 GB / 54 GB | Hand |
| 101 | NemoClaw (an AI agent experiment) | 4 / 16 GB / 54 GB | Hand |
| 102 | AI platform | 16 / 48 GB / 100 GB | Hand, then Terraform, then Pulumi (imported) |
| 200 | Disposable AI-coding VM | 4 / 8 GB / 40 GB | Pulumi |
| 9000 | Ubuntu 24.04 cloud-init template | – | Shell script |

All VMs were set to start on boot.

## AI platform

```mermaid
flowchart TB
  client["Clients: chat UI, simple-chat, mcp-agent, coding agents"] --> caddy["Caddy<br/>(HTTP, routes by hostname)"]
  caddy --> litellm["LiteLLM gateway"]
  caddy --> langfuse["Langfuse web"]
  caddy --> webui["Open WebUI"]
  caddy --> minioc["MinIO console"]
  litellm --> ollama["Ollama on the VM<br/>(CPU, 3B–30B)"]
  litellm --> remote["Ollama on the Mac<br/>(32B–72B, over the home LAN)"]
  litellm --> cloud["Cloud APIs<br/>(Anthropic, OpenAI)"]
  litellm -. traces .-> langfuse
  langfuse --> pg["Postgres + pgvector"]
  langfuse --> ch["ClickHouse"]
  langfuse --> redis["Redis"]
  langfuse --> minio["MinIO"]
  worker["Langfuse worker"] --> ch
```

- Docker Compose on VM 102: 10 long-running services and one init container [V, H]. The definition is in `ai-platform/`, as are its configuration and scripts.
- **The gateway decides where a request runs:**
  - small models on the VM's CPU;
  - larger models on the Mac when it is on the home network;
  - cloud models with API keys.

  In the original, four local model names fell back to a cloud model when the Mac was unreachable. The reconstruction removes that fallback (see [ADR 0008](decisions/0008-inference.md)).
- Langfuse records every gateway call [V].
- HTTP only, inside the lab [V].
- Deployed by copying files to the VM [H, I]. A git-based deploy script exists but was not used there.

## Disposable AI-coding VMs

- Created and destroyed with Pulumi, separately from the lab VMs; each has its own state [V].
- On first boot, cloud-init installs Docker, Node, Python and several AI coding CLIs. The VM then joins the tailnet with its own single-use, pre-authorized, tagged key, which Pulumi mints [V, H].
- The firewall (UFW) allows SSH only on the Tailscale interface. The management address does not answer SSH [H].
- The agent user is in the `docker` group. That is root-equivalent on the VM, accepted because the VM itself is the sandbox [V].

## Operations

- **From the Mac:**
  - `ops/lab-connect.sh`: find the SRX and add the route;
  - `ops/lab-startup.sh`: power on through the iDRAC and wait for services;
  - `ops/lab-shutdown.sh`: VMs, hypervisor, server, switch, firewall, in that order;
  - `ops/console.sh`: serial consoles.
- No monitoring or alerting [V].
- **Configuration source of truth:** the device configurations themselves, plus documentation and a manual sync checklist [V]. In this repository, one `site.yaml` drives the code, and the DNS entries for the SRX are generated from it (`node tools/site/cli.ts dns`). The output is pasted by hand; nothing pushes to network devices. The sanitized device configurations are in [network/configs](../network/README.md).

## Power

- The house has a standby generator, tested weekly [R].
- The UPS carried the whole rack from 05-22 [V].
- Measured draw: about 280 W at idle for the whole lab, of which the server was about 220 W. Under 16-vCPU inference: about 400 W [H]. Details in [validation.md](validation.md).
- BIOS AC Power Recovery: off in May [M]; "Last" in December [H].
