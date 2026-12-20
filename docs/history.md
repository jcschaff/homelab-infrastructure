# History

How the lab came about, what I used it for, and why I paused it. All dates are 2026.

## In short
I planned the lab in February, built it in March, and spent April and May mostly on AI infrastructure. After that it sat idle until the end of October, when I powered it down: I hadn't used it for months, and it was drawing close to 300 W around the clock.

I had three goals:
1. **Learn networking** on a real firewall and switch, Junos in particular.
2. **Host large network emulations,** which looked expensive to run in the cloud for long periods.
3. **Build a local AI environment** that I understood well enough to trust, later on, with sensitive data and with AI agents working on it.

They worked out unevenly:
- **Networking:** within four days of the first console session, the firewall, switch, VLANs, NAT and DNS were working. The knowledge went less deep than I had planned; [methodology.md](methodology.md) is about why.
- **Emulation:** I never got to it at scale. The emulation VM stayed at 4 vCPUs.
- **AI:** this is where most of the effort went: a gateway with observability, hybrid local and cloud inference, and sandboxed VMs for coding agents. I deliberately never put sensitive data on it. I wanted to understand the environment fully first, and I didn't get that far ([sensitive-data-readiness.md](sensitive-data-readiness.md)).

## Timeline
| Date | Event |
|---|---|
| 02-09 | Planning conversation with ChatGPT: Proxmox, a firewall, VLANs, ZFS, several nodes |
| 02-11 → 02-13 | Server, firewall, 48-port switch and boot module bought, all used |
| 03-22 → 03-23 | Boot module installed; Proxmox VE installed through the iDRAC virtual console, before any network existed |
| 03-24 → 03-27 | Firewall and switch configured over their consoles; DNS; scripts to connect, start and stop the lab |
| 03-26 → 03-28 | First VMs: containerlab for emulation, and an AI agent experiment (NemoClaw) |
| 04-02 → 04-06 | SAS SSDs and more HDDs installed; RAID rebuilt; two drives dead on arrival |
| 04-04 → 04-05 | AI stack built; its VM made by hand, then again with Terraform |
| 04-16 → 04-17 | Terraform replaced by Pulumi in TypeScript; the running VM imported, not recreated |
| 04-19 → 04-22 | Lab moved to a new home and into an 18U open-frame rack |
| 04-24 → 04-27 | Loud 48-port switch replaced by a fanless 12-port EX2300-C |
| 04-25 → 04-26 | A laptop added as a remote inference server; MCP agent; chat UI |
| 04-29 | CPU inference measured: 5.07 tokens/s with a 30B mixture-of-experts model |
| 05-09 → 05-20 | Disposable VMs for AI coding agents, reachable only over Tailscale |
| 05-19 | A generator test takes down the network gear; the lab is unreachable |
| 05-22 | UPS installed; last development work |
| 05-23 → 10-30 | The server runs without a single restart, mostly idle |
| 10-30 | Lab powered down |
| 12-19 | Lab powered up again for two validation sessions |

## Planning
The planning conversation sketched Proxmox on one large node and several small ones, a firewall VM, ZFS, and VMs on tagged VLANs. What I built differs in most respects:
- **One server.** The small nodes never materialized.
- **A physical SRX340, not a firewall VM.** I wanted Junos on real hardware ([ADR 0002](decisions/0002-physical-juniper.md)).
- **PERC hardware RAID, not ZFS.** I wanted to add and remove used drives freely; I didn't evaluate ZFS ([ADR 0003](decisions/0003-storage-raid-lvm.md)).
- **One flat management network.** It was simpler, and I never went back to it ([ADR 0004](decisions/0004-flat-management-network.md)).
- **All routing on the firewall,** with little routing explored.

I chose Proxmox because it was simple enough to start small and capable enough for larger installations. VMware was also changing its license terms, and many institutions were looking for alternatives ([ADR 0011](decisions/0011-proxmox.md)).

I bought the server two days after that conversation.

## Build
The server arrived with three HDDs. I installed it while the network equipment was still in its boxes: first over a direct iDRAC connection, then through the iDRAC's virtual console. Until the April move the lab stood in a temporary location.

Claude and I configured the firewall and switch over their serial consoles. Claude proposed Junos commands; I applied them, pasted the output back, and we worked from there. A full path from the home network to the server worked after three days. The surprises came out of that loop, not from anything we knew in advance:
- zero-touch provisioning kept overriding the configuration until I set and then deleted it;
- the DNS proxy needed `cache` entries, not static host mappings.

## Storage
In early April I added four SAS SSDs and more 4 TB HDDs, and built three RAID volumes: six HDDs in RAID 5, the four SSDs in RAID 5, and a single SATA SSD. Two of the used HDDs were dead on arrival; one of them was still in its bay in December.

In practice only the SSD volume ever held VM disks. When I looked in December, the other two were empty.

## AI infrastructure
This is where most of the work went. The stack ran on Docker Compose on one VM:
- an LLM gateway (LiteLLM), with every call traced in Langfuse;
- local CPU inference (Ollama), a chat UI, and the databases behind them.

Small models ran on the server's CPUs, larger ones on a laptop with more memory, and cloud models with API keys. Provisioning moved from hand-made VMs to Terraform, and two weeks later to Pulumi in TypeScript.

The last piece was disposable VMs for AI coding agents. Each got its own single-use Tailscale key, and accepted SSH only over Tailscale.

The stack's own records show modest use, all in April: 71 traced requests, 64 gateway calls, and under a dollar of cloud spend.

## Move and power
On 04-22 the lab moved into an 18U open-frame rack in a new home. The new home router handed out addresses in the lab's range, so I renumbered the home network. The 48-port switch turned out to be too loud for the room, and a fanless 12-port model replaced it.

The house has a standby generator that runs a transfer test every Tuesday. Before the UPS, the firewall and switch went down during these tests. My notes from the time say the server rode through on its power supplies, and the iDRAC log agrees for every Tuesday it covers. It has a gap in mid-May.

After a test took the lab offline on 05-19, I bought a UPS. When power came back after installing it on 05-22, the server stayed off until I started it by hand the next day; my notes put that down to the BIOS power-recovery setting. By December the setting was "restore last state". I don't know when it changed.

## Idle, then paused
Development stopped after 05-22. The server then ran for about 160 days without a restart, doing nothing useful as far as the logs show. On 10-30 I shut everything down. The lab drew about 280 W at idle, 220 W of it the server, and I wasn't using it.

That was a pause, not the end. The hardware is intact, and in December I powered it up again to validate this repository ([validation.md](validation.md)).

## Cost
I'm giving proportions, not figures. The shares are of the hardware purchases in my records. Those are incomplete: the UPS, the SATA SSD, replacement drives and cables are missing. Two radios bought for home-automation experiments that never started are left out.

| Share | What |
|---|---|
| 38 % | The server, used, with both CPUs, 128 GB and HDDs |
| 34 % | Four used 1.92 TB SAS SSDs |
| 10 % | More HDDs, the boot module, drive caddies and adapters |
| 9 % | The rack |
| 8 % | The firewall and both switches |
| 1 % | Console cables |

The SSDs were the largest discretionary purchase, and they held every VM disk the lab ever had. The network gear was cheap used: the firewall and the first switch together cost less than the quiet replacement switch. At idle, the lab used about 2,450 kWh a year.

## What it wasn't
- **A production system.** Nothing depended on it. It had no monitoring, and no backups: I had planned them, but they were never urgent for an experimental server with nothing irreplaceable on it.
- **A home for sensitive data.** None was ever put on it.
- **Exposed to the internet.** It sat behind the home router, and the firewall's outside port faced only the home network.
