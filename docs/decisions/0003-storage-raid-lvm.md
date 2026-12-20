# 0003 PERC hardware RAID with LVM; ZFS not evaluated

**Date:** March–April 2026 · **Rationale status:** partly reconstructed

## Context
The server came with a PERC H730P RAID controller and three HDDs. Used SAS SSDs and more 4 TB HDDs were bought in late March [V]. The planning conversation had suggested ZFS [R].

## Decision
Three PERC virtual disks, each presented to Proxmox as plain (thick) LVM storage [V, H]:
- HDD-Bulk: RAID 5 on 6 HDDs;
- SAS-SSD: RAID 5 on 4 SSDs;
- SATA-SSD: a single SSD as RAID 0.

## Reasons
- Add and remove used drives of uncertain reliability through the controller [R].
- Maximize SSD capacity [R].
- RAID 0 for speed on one volume, relying on the HDD volume for backups [R].
- ZFS was not evaluated [R]. This is recorded as an omission, not a decision against it.

## Consequences
- The controller handled the rebuild and recovery when drives were added in April. Two drives were dead on arrival [V, H].
- Thick LVM gives no VM snapshots, and drive health is visible only through the controller and the iDRAC [I].
- **Two of the three volumes were never used:** in December, HDD-Bulk and SATA-SSD held no data [H]. The backups the HDD volume was meant for were never set up (see [0010](0010-power-and-backups.md)).
- All drives were healthy in December, apart from the one that arrived dead [H].
