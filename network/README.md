# Network configuration

The SRX340 and EX2300-C-12P configurations as captured from the devices on 2026-12-19. They had not changed since April: the SRX's last commit was on 2026-04-28 [H]. This is the **historical record** tier. These files document what ran; nothing in this repository pushes configuration to the devices.

| File | Device |
|---|---|
| `configs/srx340.set` | SRX340, Junos 23.4R2-S2.1 |
| `configs/ex2300-c.set` | EX2300-C-12P, Junos 18.2R3-S2.9 |

## How they were sanitized
They were generated from the raw captures (kept in the private site repository) by a script that is also kept there, because its substitution table holds the real values:
- **Removed:** password hashes and SSH keys, and the switch's serial number, which Junos puts in its DHCP vendor ID.
- **Mapped to the synthetic plan**, keeping the host part of each address:

| Real network | Synthetic | Note |
|---|---|---|
| Management, VLAN 100 | 172.30.100.0/24 | as in `config/examples/site.example.yaml` |
| VLAN 10 "servers" | 172.30.110.0/24 | |
| VLAN 20 "lab-devices" | 172.30.120.0/24 | |
| SRX factory-default networks (`fxp0`, `irb.0`) | 198.51.100.0/24, 203.0.113.0/24 | |
| Lab domain | `lab.example` | |

- **Kept verbatim:** everything else, including the factory defaults that were never removed, and the public DNS forwarders.

The script fails if anything that looks like a real address or the real domain remains. The repository's leak guard then checks the output.

## Reading them
[architecture.md](../docs/architecture.md) describes the design, and [sensitive-data-readiness.md](../docs/sensitive-data-readiness.md) its weaknesses. The main points:
- **SRX:**
  - `ge-0/0/0` is the WAN port (DHCP from the home network);
  - `ge-0/0/1` is an 802.1Q trunk to the switch with units for VLANs 10, 20 and 100;
  - zones `untrust` and `trust`; source NAT from trust to untrust;
  - **permit-all policies, including `untrust` → `trust`** (`allow-mgmt`);
  - DNS proxy with `cache` entries for the lab domain.
- **SRX factory defaults still present:**
  - the LTE dialer (`cl-1/0/0`, `dl0`);
  - a DHCP client on `ge-0/0/15`;
  - the `vlan-trust` switching group on `ge-0/0/2`–`14`;
  - DHCP pools on `fxp0` and `irb.0`;
  - phone-home;
  - TFTP and HTTPS host-inbound services on the WAN side.
- **EX:**
  - `ge-0/0/0` trunks VLANs 10, 20 and 100 to the SRX;
  - `ge-0/0/1` (the server's first onboard port) and `ge-0/0/2` (iDRAC) are access ports on VLAN 100;
  - the other ports are in the default VLAN;
  - no NTP;
  - DHCP-service tracing at level `all`, left on from the bring-up.

## DNS entries
`node tools/site/cli.ts dns` generates the DNS-proxy lines from `site.yaml`. They are pasted on the SRX by hand, in configuration mode, then committed [N].

The generator was checked offline against the captured SRX configuration, with the real `site.yaml` (2026-12-20):
- the DNS-proxy interfaces, the forwarders and the seven host entries are identical;
- the only differences are deliberate: the reconstruction's `site.yaml` adds the new `ailab-r` VM and points the AI-platform aliases (`litellm`, `langfuse`, `minio`, `chat`) at it, instead of at the original VM.
