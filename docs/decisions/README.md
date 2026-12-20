# Decision records

Ten records, written in December 2026 about decisions made between February and May 2026. They are retrospective: none of them existed as a document at the time.

Each record has a **rationale status** line, so it is clear how much of the "why" is known:
- **recorded:** the reasoning is in a record from the time (commit message, design note, the owner's own prompts);
- **recalled:** the owner remembers the reasoning, but it was not written down;
- **partly reconstructed:** some reasoning is recalled, and the rest is inferred and marked as such;
- **not recorded:** the decision is known; the reasoning is not.

Evidence labels in the text are as in [history.md](../history.md).

| # | Decision | Rationale status |
|---|---|---|
| [0001](0001-own-hardware.md) | Own used hardware instead of the cloud | recalled |
| [0002](0002-physical-juniper.md) | Physical Juniper firewall and switch instead of a firewall VM | recalled |
| [0003](0003-storage-raid-lvm.md) | PERC hardware RAID with LVM; ZFS not evaluated | partly reconstructed |
| [0004](0004-flat-management-network.md) | One flat management network, reached from the home LAN | recalled, with doubts recorded |
| [0005](0005-dns-on-srx.md) | DNS on the firewall's DNS proxy | recorded |
| [0006](0006-provisioning.md) | Provisioning: by hand, then Terraform, then Pulumi; cloud-init, no configuration management | recalled and recorded |
| [0007](0007-ai-platform.md) | AI platform on Docker Compose with a gateway and observability from day one | recorded |
| [0008](0008-inference.md) | Hybrid inference; no GPU; CPU ceiling accepted | recorded |
| [0009](0009-agent-vms.md) | Disposable AI-coding VMs on Tailscale | recorded |
| [0010](0010-power-and-backups.md) | Power protection proportional to one experimental server; backups planned but deferred | recalled and recorded |

The choice of Proxmox VE is not a record, because nothing about it is known beyond the choice itself. The owner read about it before planning began, and was satisfied with it, but did not write down or recall the trade-offs [R].
