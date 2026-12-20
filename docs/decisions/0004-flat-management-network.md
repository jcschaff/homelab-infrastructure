# 0004 One flat management network, reached from the home LAN

**Date:** March 2026 · **Rationale status:** recalled, with doubts recorded at the time

## Context
The lab sits behind the home router. The owner wanted to reach it from a laptop on the home network, without extra cables [V].

## Decision
- **VLAN 100 for everything:** hypervisor, iDRAC, network devices and all VMs. The Proxmox bridge is untagged and not VLAN-aware [H].
- **Access from the home LAN:**
  - a static route on the laptop to the management network via the firewall's WAN address;
  - a firewall policy that permits all traffic from the home side to the lab side [V, H].

## Reasons
Simplicity [R]. The lab was never exposed to the internet and never held production or sensitive workloads [R].

## Doubts recorded at the time
The owner questioned both halves while building it [V]:
- whether it was safe to let the home network reach the management plane;
- whether application VMs belonged on the same VLAN as the iDRAC and the network devices.

Neither was changed.

## Consequences
- Any device on the home network could reach the hypervisor, the iDRAC and the network devices [V]. This is the first item in [sensitive-data-readiness.md](../sensitive-data-readiness.md) (in progress).
- **Fragile coupling to the home network.** The lab became unreachable or needed rework after each change on the home side [V, H]:
  - a subnet collision after the move (04-23);
  - a router unplugged during UPS work (05-22);
  - a new provider and router (after October).
- The address lookup in `lab-connect.sh` relied on a broadcast ping, which the firewall ignores. In December it found the firewall only after an ordinary ping [H]. It was rewritten (see [validation.md](../validation.md)).
