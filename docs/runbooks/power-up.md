# Power up

As carried out on 2026-12-19. `ops/lab-startup.sh` automates steps 3–6, but has not yet been tested on the hardware.

1. **UPS on.** Everything in the rack is on it.
2. **SRX.** It was halted at the last shutdown, so press its power button. It boots in about 3 minutes. To watch, open the console with `ops/console.sh srx` (exit `screen` with Ctrl-A K).
3. **Connect the Mac:** `ops/lab-connect.sh`.
   - It finds the SRX's WAN address on the home network by its MAC, sweeping the configured home network if the ARP cache has no entry. It then adds a route to the management network (sudo) and pings each lab host.
   - `--find-only` prints the address without changing anything.
   - If it fails, the SRX console shows the WAN lease: `show dhcp client binding`.
4. **EX.** Boots on power. It has no NTP, so its clock starts in 2020; ignore its log timestamps.
5. **Server.** The iDRAC is up about two minutes after AC power returns. The host itself follows the BIOS AC-recovery setting ("Last" in December), so it may stay off. Power it on with the **front** power button, or:
   ```sh
   ssh -o PubkeyAuthentication=no root@<idrac> racadm serveraction powerup
   ```
   The fans run at full speed through POST. Proxmox answered ping about 2 min 30 s after the button.
6. **VMs** with `onboot` set start by themselves. On 2026-12-19 all four did.

Notes:
- Check the power cords if the switch reports the server's ports (`ge-0/0/1`, `ge-0/0/2`) as down: on 2026-12-19 the server's power cord had come out.
- Avoid the weekly generator test day (Tuesday).
