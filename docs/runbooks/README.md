# Runbooks

Only procedures that were actually carried out on the hardware are here, as they were run on 2026-12-19 (see [validation.md](../validation.md)). Hosts are named by role (`<proxmox>`, `<idrac>`, `<lab-vm>`). Their addresses come from `site.yaml` in the private site repository.

| Runbook | Covers | Last run |
|---|---|---|
| [power-up.md](power-up.md) | Network first, then the server; connecting the Mac | 2026-12-19, by hand |
| [power-down.md](power-down.md) | `ops/lab-shutdown.sh`, then the UPS | 2026-12-19 |
| [lab-vm-and-ai-platform.md](lab-vm-and-ai-platform.md) | Template, lab VM, AI platform, clients; and their removal | 2026-12-19 |
| [agent-vm.md](agent-vm.md) | Disposable AI-coding VM; and its removal | 2026-12-19 |

**Not yet run, so not a runbook:** `ops/lab-startup.sh`, which automates the power-up. It is listed for the next power-up in [validation.md](../validation.md).

Common prerequisites on the Mac:
- `nvm use` (Node 24);
- `npm run setup -- <site repo>` once per clone;
- for anything that uses SSH keys, a loaded SSH agent (`ssh-add`). The Proxmox provider uploads snippets over SSH through the agent.

macOS: the terminal app needs the **Local Network** permission (System Settings → Privacy & Security). Without it, connections fail with "no route to host" even though the route is correct (see [lessons.md](../lessons.md), 04-25).
