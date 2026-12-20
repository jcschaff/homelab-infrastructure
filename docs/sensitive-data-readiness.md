# Sensitive-data readiness

One goal of the lab was a local environment, understood well enough to be trusted later with sensitive data: documents, finances, and AI agents working on them [R]. **No sensitive data was ever put on it** [R]. This page lists what would have had to change first, from the state found on the hardware in December 2026.

It is a gap list, not a design. Items marked **done** were changed in this repository's reconstruction. Everything else is **proposed** and not implemented. Evidence labels are as in [history.md](history.md).

## 1. Network
| As built | Would have to change | Status |
|---|---|---|
| The firewall permits all traffic from the home network into the lab, so any home device reaches the hypervisor, the iDRAC and the network devices [H] | Allow only named laptops (or a VPN), and only to the services they need | proposed |
| One flat VLAN: VMs share the management network with the hypervisor, the iDRAC and the network devices. The Proxmox bridge is not VLAN-aware [H] | Management on its own VLAN; workloads on others (VLANs 10 and 20 already exist); a VLAN-aware bridge; inter-VLAN policy on the firewall | proposed |
| The firewall's web UI is reachable from the home side; factory defaults (LTE interface, phone-home, TFTP, a spare-port DHCP client) were never removed [H] | Remove what is unused; manage only from the management VLAN | proposed |
| The switch runs 2019-era Junos with no NTP [H] | Upgrade; time sync on every device | proposed |

## 2. Access and credentials
| As built | Would have to change | Status |
|---|---|---|
| One password reused across lab devices (at least the firewall and the iDRAC) and outside the lab [V] | Unique credentials per device; SSH keys only for the devices that allow it | proposed; rotation planned for the next power-up |
| The VM console password is written in plain text into the cloud-init snippet on the hypervisor [H] | SSH keys only, with no console password | proposed (kept on purpose in the reconstruction; see [reconstruction-changes.md](reconstruction-changes.md)) |
| Pulumi secrets with an empty passphrase, state on a laptop [V] | Encrypted configuration with a real passphrase | **done** |
| Stack services defaulted to placeholder credentials when unset [V] | Fail if unset; generate them at bootstrap | **done** |
| Scripts disabled SSH host-key checking [V] | `accept-new`: a changed key stops the script | **done** |

## 3. Where data goes
| As built | Would have to change | Status |
|---|---|---|
| Four "local" model names fell back to a cloud model when the laptop serving them was unreachable [V] | A local model name never leaves the premises; an unreachable model fails | **done** |
| Large "local" models ran on a laptop over home Wi-Fi [V] | Treat the laptop as part of the trust boundary, or run sensitive inference only on the server | proposed |
| **Langfuse stores every prompt and response in full** (Postgres, ClickHouse, MinIO) [V] | Decide what is traced at all; retention limits; encryption at rest; access control on the observability UI. The observability store would hold the most sensitive data of all | proposed |
| Postgres published on the VM's network interface [V] | Not published | **done** |
| HTTP only inside the lab [V] | TLS on every service, including between the gateway and the models | proposed |
| Agent VMs have unrestricted internet egress, by tailnet policy [V] | Egress limited to what the agent needs. An agent with data and open egress is an exfiltration path | proposed |

## 4. Data protection
| As built | Would have to change | Status |
|---|---|---|
| No backups [H] | Encrypted backups to another device, restore-tested | proposed |
| No encryption at rest on the RAID volumes [I] | Encrypted storage for the data volumes | proposed |
| VM disks on thick LVM, no snapshots [H] | Snapshot-capable storage, at least for data VMs | proposed |

## 5. Software supply chain
| As built | Would have to change | Status |
|---|---|---|
| Container images on floating tags (`latest`, `main`) [V] | Pinned versions | **done** (pinned to what ran) |
| Two pinned images can no longer be pulled publicly (MinIO) [H] | A local registry or saved copies for every image in use | proposed |
| Agent VMs install tools with `curl … \| sh`, unpinned, at first boot [V] | Pinned versions from verified sources | proposed (kept on purpose for current tools) |
| No patch process for the hypervisor, VMs or network devices [V] | Scheduled updates, and a record of them | proposed |

## 6. Isolation of AI agents
| As built | Would have to change | Status |
|---|---|---|
| The agent user is in the `docker` group, so it is root on its VM [V] | Acceptable only while the VM holds nothing sensitive; otherwise rootless containers and a separate data path | proposed |
| Agent VMs sit on the management network; inside the lab, the host firewall is the only barrier [H, I] | Their own VLAN with no route to management | proposed |

## 7. Operations
| As built | Would have to change | Status |
|---|---|---|
| No monitoring or alerting [V] | At least health, disk and backup alerts | proposed |
| No central logs; the switch's timestamps are meaningless [H] | Central, time-synced logs, kept for a defined period | proposed |
| Device configuration exists only on the devices [V] | Configuration in version control, with changes reviewed | proposed |

## Assessment
**Six corrections were cheap and are done.** **The large gaps are structural:**
- network segmentation and access control;
- protection of the observability data;
- backups;
- agent egress.

These are the work the owner deliberately put off until he understood the system [R]. None of them was attempted on this hardware.
