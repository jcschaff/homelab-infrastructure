# 0005 DNS on the firewall's DNS proxy

**Date:** 2026-04-03 · **Rationale status:** recorded

## Context
Lab names were first served by dnsmasq on the containerlab VM [V]. When that VM or the hypervisor was down, names stopped resolving, including the names needed to bring things back up [V].

## Decision
Serve the lab domain from the SRX's DNS proxy, with static entries, and forward everything else [V, H]. The laptop sends the lab domain to the firewall through a resolver file [V].

## Consequences
- Names work whenever the firewall is up, which is first on and last off [V].
- A Junos detail learned on the way: the entries had to be DNS-proxy `cache` entries; static host mappings did not work for this [V].
- **Every new host meant a manual edit on the firewall**, tracked by a sync checklist [V]. In this repository the entries are generated from `site.yaml` (`node tools/site/cli.ts dns`) and pasted by hand. That is new work, not original [N].
