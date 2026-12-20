# History

How the lab came about, what it was used for, and why it was paused. All dates are 2026.

Evidence labels used in this document:
- **[V]** verified in a record from the time: repository and git history, infrastructure-as-code state, device logs, or the owner's own prompts to the AI assistant;
- **[H]** verified on the hardware in December 2026 (see [validation.md](validation.md));
- **[M]** an AI assistant's note written at the time (contemporaneous, but not the owner's words);
- **[R]** recalled by the owner in December 2026;
- **[I]** inferred;
- **[N]** newly implemented in the December 2026 reconstruction;
- **[?]** unknown.

## Summary

The lab was planned in February, built in March, and used mostly for AI infrastructure in April and May. It then ran idle until the end of October, when the owner paused it: he powered it down to save electricity, having not used it for several months [R].

It had three goals [R]:
1. Learn networking on a real firewall and switch.
2. Host large network-device emulations that looked expensive to run in the cloud.
3. Build a local, fully understood environment for AI workloads and agents that might later handle sensitive data.

The hardware was a used Dell PowerEdge R740xd, a Juniper SRX340 firewall and a Juniper EX2300 switch [V]. Most of the build was done with an AI coding assistant in the loop. That shaped both how fast it went and what was learned (see [methodology.md](methodology.md)).

The goals were met unevenly:
- **Networking:** operationally met. A working firewall, VLAN, NAT and DNS setup was built in about four days [V]. Deeper Junos knowledge was not, as discussed in the methodology.
- **Emulation:** never pursued at scale. The emulation VM stayed at 4 vCPUs [V].
- **AI:** got most of the effort: an LLM gateway with observability, hybrid local and cloud inference, and disposable VMs for coding agents [V]. **No sensitive data was ever put on the server** [R]. That was deliberate: the owner wanted an environment he fully understood before trusting it with any.

## Timeline

| Date | Event | Evidence |
|---|---|---|
| 02-09 | Planning conversation with a general-purpose AI assistant: Proxmox, a firewall, VLANs, ZFS, several nodes | R |
| 02-11 → 02-13 | Server, firewall, 48-port switch and boot module bought used | V |
| 03-22 | First iDRAC contact; boot module (BOSS-S1, mirrored M.2) installed | V |
| 03-23 | Proxmox VE 9.1 installed through the iDRAC virtual console, before any network existed | V |
| 03-24 → 03-26 | Firewall and switch configured from their consoles; end-to-end path to the server | V |
| 03-26 → 03-28 | First VMs: containerlab (emulation) and an AI agent experiment (NemoClaw) | V |
| 03-27 | DNS, iDRAC on the management VLAN; scripts to connect, start and stop the lab from a laptop | V |
| 04-02 → 04-06 | SAS SSDs and 4 TB HDDs installed; RAID volumes rebuilt; two drives dead on arrival | V, H |
| 04-04 → 04-05 | AI stack built; its VM created by hand, then again with Terraform | V |
| 04-16 → 04-17 | Terraform replaced by Pulumi (TypeScript); the existing VM imported, not recreated | V |
| 04-19 → 04-22 | Lab shut down, moved, installed in an 18U open-frame rack | V, H |
| 04-24 → 04-27 | Loud 48-port switch replaced by a fanless 12-port EX2300-C | V |
| 04-25 → 04-26 | A laptop on the home network added as a remote inference server; MCP agent; chat UI | V |
| 04-29 | CPU inference measured: 5.07 tokens/s with a 30B mixture-of-experts model | M, H |
| 05-09 → 05-20 | Disposable VMs for AI coding agents, reachable only over Tailscale | V |
| 05-19 | Weekly generator test; the network gear went down, so the lab was unreachable | V |
| 05-22 | UPS installed. Last development activity | V, H |
| 05-23 | Server powered on by hand after the UPS work. It then ran **without interruption until 10-30** | H |
| 10-30 | Paused: shut down by hand (power buttons, then UPS) to save electricity | V, H |
| after 10-30 | Home internet provider and router replaced. The lab was off | R |
| 12-19 | Two validation sessions on the hardware for this repository | H |

## Phases

### Planning (February)
The planning conversation suggested Proxmox on one large and several small nodes, a firewall VM, ZFS, and a VLAN-aware bridge [R]. What was built differs in most respects:

| Suggested | Built | Why |
|---|---|---|
| One large and several small nodes | One server | The small nodes never materialized [R] |
| Firewall VM | Physical SRX340 | To learn Junos on real hardware [R] |
| ZFS | PERC hardware RAID with LVM | ZFS was not evaluated [R] |
| VLAN-aware bridge, tagged VMs | Untagged bridge on a management access port | Simplicity; never revisited [R] |
| Routing on the L3 switch | All routing on the firewall | Little routing was explored [R] |

Why Proxmox was chosen was never written down, and the owner does not recall the trade-offs, only that he was satisfied with it [R]. It is recorded here as such rather than reconstructed.

### Build (March)
The server was bought with three HDDs and was installed while the network equipment was still boxed: first through a direct iDRAC connection, then through the iDRAC virtual console [V]. The lab stood in a temporary location until the April move [V].

The firewall and switch were configured over their serial consoles with the AI assistant supplying Junos commands, and the owner applying them and pasting the output back [V]. A full path from the home network to the management VLAN worked after three days [V]. Two Junos details were found in that loop rather than known in advance:
- the zero-touch-provisioning state had to be cleared before the configuration would stick;
- the DNS proxy needed `cache` entries rather than static host mappings.

### Storage (early April)
SAS SSDs and 4 TB HDDs were added, and three PERC RAID volumes were built:
- HDD-Bulk: RAID 5, 6 × 4 TB;
- SAS-SSD: RAID 5, 4 × 1.92 TB;
- SATA-SSD: a single-disk RAID 0.

The choice of hardware RAID over ZFS came from wanting to add and remove used drives freely, and to maximize SSD capacity [R]. Two of the used HDDs were dead on arrival. One of them was still in the chassis in December, reported as failed [V, H]. The drive faults in the logs all date from that installation week, apart from that dead drive [H].

In practice only the SAS-SSD volume ever held VM disks. HDD-Bulk and SATA-SSD were found unused in December [H].

### AI infrastructure (April–May)
This is where most of the effort went [V]. The stack ran as Docker Compose on one VM:
- an LLM gateway (LiteLLM) and LLM observability (Langfuse);
- local CPU inference (Ollama);
- a chat UI;
- supporting databases.

Requests could go to small local models on the server, to larger models on a laptop with more memory, or to cloud models. Provisioning moved from manual work to Terraform, and two weeks later to Pulumi in TypeScript [V].

Disposable VMs for AI coding agents came last. Each got its own single-use Tailscale key, and SSH was allowed only over Tailscale [V].

Recorded use of the stack was modest and is confined to April: 71 traced requests and 64 gateway calls. The cloud spend was under a dollar [H].

### Move and power (late April–May)
The lab moved into an 18U open-frame rack in a new home on 04-22 [V]. A home/lab subnet collision followed, and the home router was renumbered [V]. The 48-port switch was replaced by a fanless 12-port model because of noise [V].

The house's standby generator runs a transfer test every Tuesday [R]. Before the UPS:
- the firewall and switch went down during the tests [M];
- the server rode through on its power supplies, according to a note made at the time [M].

The iDRAC's power log supports this: it records no loss of AC power on any Tuesday it covers [H]. It does not cover two Tuesdays in mid-May, because the iDRAC recovered from log corruption on 05-22 and the entries for about 05-10 to 05-21 are missing [H].

A UPS (CyberPower CP1500PFCLCD) was installed on 05-22. When power returned that day, the server stayed off [M] and was started by hand early the next day [H]. A note from the time attributes this to the BIOS AC-recovery setting being off [M]. By December, the setting was "restore last state" [H]. When it was changed is not recorded [?].

### Idle and paused (June–October)
Development activity stops after 05-22 [V]. The server ran from 05-23 to 10-30 without a single restart: about 160 days [H]. Nothing in the logs suggests it was doing useful work in that period [I].

On 10-30 the owner shut everything down [V]. He had not used the lab for several months, and leaving it running cost electricity for nothing [R]. The shutdown is a pause, not a decommissioning: the hardware is intact and was powered up again for this repository's validation [H]. In December, the lab drew about 280 W at idle in total, of which about 220 W was the server [H].

## Cost
Shown as proportions only. The shares are of the hardware purchases in the owner's records [V]. The records are incomplete: the UPS, the SATA SSD, replacement drives and cables are missing, so the total was somewhat higher. Two radios bought for home-automation experiments are excluded, because those experiments never started [R].

| Share | What |
|---|---|
| 38 % | The server, used, with both CPUs, 128 GB and HDDs |
| 34 % | Four used 1.92 TB SAS SSDs |
| 10 % | More HDDs, the boot module, drive caddies and adapters |
| 9 % | The rack |
| 8 % | The firewall and both switches |
| 1 % | Console cables |

Three things stand out:
- **The SAS SSDs were the largest discretionary purchase, a third of the total.** That volume held every VM disk the lab ever had [H].
- **Network equipment was cheap used.** The firewall and the first switch together cost less than the quiet replacement switch.
- **Running cost.** At about 280 W around the clock, the lab used roughly 2,450 kWh a year [H]. Since the lab was unused, that is why it was paused rather than left running [V, R].

## What the lab was not
- **Not a production system.** Nothing depended on it, it had no monitoring, and it had no backups [V, H]. Backups were planned, but never urgent for an experimental server with nothing irreplaceable on it, and were not set up [R].
- **Not used for sensitive data** [R].
- **Not internet-facing.** It sat behind the home router, and the firewall's internet side faced only the home network [V].
