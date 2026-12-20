# 0010 Power protection proportional to one experimental server; backups planned but deferred

**Date:** May 2026 · **Rationale status:** recalled and recorded

## Context
The house has a standby generator that runs a transfer test every week [R]. The lab had one server, no production workloads, and no sensitive data [R].

## Decisions
1. **No UPS at first.** The server rode through the transfer tests on its power supplies, but the firewall and switch did not [M, H]. After a test on 05-19 left the lab unreachable, a **desktop pure-sine UPS** (CyberPower CP1500PFCLCD) was bought. A rack-mount unit was considered and skipped to save money [V].
2. **Backups planned, but deferred.** The owner intended to set up backups, with VMs going to the HDD volume [V, R]. It was never urgent: one experimental server, with nothing irreplaceable on it [R]. They were never set up, so the RAID volumes were the only protection [H].
3. **Pause the lab when it was not being used:** power it down to save electricity (10-30) [V, R].

## Consequences
- The iDRAC log shows no loss of AC power on any generator Tuesday it covers, before or after the UPS [H].
- **BIOS AC Power Recovery decides what happens when power returns.** In May the server stayed off after an outage and was started by hand [M, H]. In December the setting was "Last" [H].
- No backup existed. Rebuilding would have meant recreating the VMs from code (the IaC-managed ones) or by hand (the others). The AI stack's data (traces, chats) would have been lost [I].
- The pause came about five months after active use stopped. The server ran idle for about 160 days at roughly 280 W for the whole lab [H].
