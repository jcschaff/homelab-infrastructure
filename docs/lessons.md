# Lessons

What went wrong, what surprised, and what was planned but never done. Each lesson has a date or a source, and an evidence label as in [history.md](history.md). Lessons drawn by hindsight, rather than found at the time, are marked as such.

## Incidents and surprises during the build and operation

| Date | What happened | Lesson | Evidence |
|---|---|---|---|
| 03-22 → 03-26 | The iDRAC accepted only keyboard-interactive SSH logins. The server's onboard ports turned out to be numbered in the reverse order of their labels; this came to light while bringing up the end-to-end path | Used enterprise hardware hides details only learned by touching it | V |
| 03-24 → 03-25 | Junos zero-touch provisioning kept overriding the new configuration until it was explicitly set and then deleted. The switch's mini-USB console port did not work | Factory state on used network gear is not "empty" | V |
| 03-24 → 03-25 | A bad commit with syntax errors, followed by a rollback. Some time was lost before noticing that the switch was not powered on | Junos's commit/rollback model earns its keep for beginners | V |
| 04-02 → 04-06 | Two used HDDs dead on arrival. The RAID volumes needed recovery, and then a rebuild | Budget time and spares for used drives | V, H |
| 04-05 | Langfuse v3 accepted traces (HTTP 201) but never showed them without its separate worker container | A 2xx response is not proof of delivery | V |
| 04-22 → 04-23 | After the move, the new home router handed out addresses in the lab's management range. The home network was renumbered | A lab behind a home router inherits every home-network change ([ADR 0004](decisions/0004-flat-management-network.md)) | V |
| 04-24 | The 48-port switch was too loud for the new location. For three days the firewall fed the server directly | Noise is a hard constraint in a home | V |
| 04-25 | A full session lost to "no route to host" that turned out to be macOS's Local Network privacy permission for the IDE's terminal, not routing | When the network looks broken from one app only, check the OS's per-app permissions first | V |
| 04-26 | After `git pull`, containers kept serving old configuration files | Bind mounts follow the inode; files replaced by rename need a container restart | V |
| 05-15 | A first deploy of the agent VMs failed on three things: an implicit CD-ROM default that broke QEMU; Ubuntu's `nodejs` package not including `npm`; and single-use keys on redeploy | The first real deploy finds what review does not | V |
| 05-16 | Tailscale hostname collisions (`-1` suffixes), and a CLI version mismatch between two installs that broke routes | Two package managers installing one tool is a bug waiting to happen | V |
| 05-16 → 05-20 | "Ephemeral" Tailscale nodes were removed after an overnight shutdown and could not rejoin | Choose the lifecycle that matches how the VM is really used; "disposable" is not "ephemeral" | V |
| 05-19 | A weekly generator test took the firewall and switch down, so the lab was unreachable | Power protection has to cover the path to the server, not just the server | V |
| 05-22 | After the UPS installation the server stayed off when power returned, although the iDRAC was up | iDRAC up is not host up; the BIOS AC-recovery setting decides | M, H |

## Found in December 2026, with hindsight

| What | Lesson | Evidence |
|---|---|---|
| The server ran idle for about 160 days at roughly 280 W for the whole lab | Decide in advance what "done with it" looks like; idle capacity is not free | H |
| Two of three storage volumes and two of three VLANs were never used | Build for the workload being run, not the one being planned | H |
| CPU inference was limited by memory bandwidth: one DIMM per socket | Check the memory population before tuning; the April NUMA analysis looked in the wrong place | H, I |
| The lab-connect lookup relied on a broadcast ping that Junos ignores | Test discovery code from a cold state, not from a machine that has just talked to the device | H |
| Three defects in the original code surfaced only when it was run from scratch | Code that has only ever run once, on the machine that wrote it, is not yet validated | H |
| The switch has no NTP and its clock resets to 2020 at every boot | Without time sync, a device's logs carry no usable timestamps | H |
| Two container images of the stack can no longer be pulled from public registries | Pinning a version does not keep it available; for reproducibility, keep a copy | H |
| The stack's observability (11 containers) recorded 71 traces in total | Infrastructure for observing usage is cheap to start and costly to keep running | H |

## Planned or considered, never done
- **Network:**
  - VMs on their own VLANs (VLANs 10 and 20 exist, unused);
  - routing on the switch;
  - upgrading the switch's 2019 Junos;
  - cleaning up the firewall's factory defaults.
- **Hypervisor:** the Proxmox no-subscription repository and updates; backups of VMs to the HDD volume.
- **Emulation:** large network-device emulation, the original reason for the server's size.
- **AI:**
  - a GPU ([ADR 0008](decisions/0008-inference.md));
  - pointing the NemoClaw agent at the gateway;
  - self-hosted n8n workflows;
  - TLS for the internal services.
- **Automation of the learning:** encoding the network build in a separate automation project of the owner's, so the knowledge would live in code he wrote himself. That project stayed a scaffold (see [methodology.md](methodology.md), in progress).
- **Home automation:** IoT and home-automation proofs of concept; the radios were bought, but nothing was started.
