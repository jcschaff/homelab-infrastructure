# 0002 Physical Juniper firewall and switch instead of a firewall VM

**Date:** February 2026 · **Rationale status:** recalled

## Context
The planning conversation offered a firewall VM on the hypervisor as an option [R]. One goal of the lab was to learn networking, and Junos in particular, on real equipment [R].

## Decision
A used SRX340 firewall and a used EX2300 switch, configured over their serial consoles [V].

## Alternatives
- **A firewall VM** (open-source firewall on Proxmox): cheaper and simpler, but not the learning goal [R].
- **An emulated Junos device:** what the lab's emulation work was meant to do later [I].

## Consequences
- Real console, zero-touch-provisioning and firmware experience. The configuration was built in about four days, with an AI assistant supplying the Junos commands [V]. What that did and did not teach is discussed in [methodology.md](../methodology.md).
- **Routing beyond a single firewall was hardly explored** [R]. VLANs 10 and 20 were created but never used [H].
- Noise: the first switch (48 ports) was too loud for a living space and was replaced by a fanless 12-port model [V].
- The switch kept its 2019-era Junos; no upgrade was done [V, H].
- Device configuration was never automated. It lives on the devices and in documentation (see [architecture.md](../architecture.md)).
