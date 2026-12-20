# Power down

```sh
ops/lab-shutdown.sh
```
Run from the Mac, connected to the lab. It uses addresses, not names, because DNS runs on the SRX, which goes down last. The order:
1. **VMs:** `sudo shutdown` on each VM listed in `site.yaml`. VMs reachable only over Tailscale are not listed; step 2 stops them.
2. **Proxmox:** shuts down the host, which stops the remaining VMs and powers the server off.
3. **iDRAC:** a power-off request, as a fallback. It needs the iDRAC password: export `SSHPASS` (used with `sshpass`), or run the script in a terminal where it can prompt.
4. **EX:** `request system halt` ("halt all the members").
5. **SRX:** `request system halt`.

Wait about a minute for the halts, then switch the **UPS off**. The EX keeps its fans running after a halt until AC power is removed.

Known issue: when the iDRAC login fails, for example because there is no terminal to prompt for the password, the script reports the iDRAC as "unreachable". This is harmless, because step 2 has already powered the server off.
