# 0011 Proxmox VE as the hypervisor

**Date:** February 2026 · **Rationale status:** recalled

## Context
I needed a hypervisor for one server, with room to grow if the lab did.

## Decision
Proxmox VE, installed on the server's boot mirror [V].

## Reasons
- **The right level:** simple enough to start small on one node, and capable enough to be a contender for larger installations [R].
- **Timing:** VMware was changing its license terms, and many institutions were looking for alternatives [R].
- **Open source, with a path to enterprise features** [R].

## Alternatives
- **XCP-ng:** it seemed heavier, with a steeper learning curve and a more centralized management model [R].

## Consequences
- It did what the lab needed: VMs from a cloud-init template, managed through its API by Terraform and then Pulumi [V, H].
- Only one node was ever used, so clustering and its shared-storage features were never tried [H].
- Setting up the update repository and regular updates was planned but never done ([lessons.md](../lessons.md)).
