#!/usr/bin/env bash
# Start the lab equipment, run from the Mac on the home network.
# Order: SRX → EX → R740xd (Proxmox and VMs with onboot start automatically).
# shellcheck source=ops/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
SRX_MGMT=$(host_ip srx); EX_MGMT=$(host_ip ex); IDRAC=$(host_ip idrac)

echo "=== Lab startup ==="
echo
echo "[1/4] SRX (router/DNS)"
echo "  Plug in the SRX AC power cable; it takes about 2-3 minutes to boot."
read -rp "  Press Enter when the SRX is plugged in and booting..."
echo "  Waiting 120 seconds for the SRX to boot..."
sleep 120

echo "  Looking for the SRX..."
# shellcheck source=ops/lab-connect.sh
. "$(dirname "${BASH_SOURCE[0]}")/lab-connect.sh"

# SRX_IP is set by lab-connect.sh. (The original re-read it from `netstat -rn`
# by grepping the CIDR, which macOS prints in abbreviated form.)
if [ -n "${SRX_IP:-}" ] && ping_ok "$SRX_IP"; then
  echo "  SRX is UP (WAN: $SRX_IP)"
  echo "  Note: the management IP ($SRX_MGMT) also needs the EX switch up"
else
  echo "  ERROR: the SRX is not responding; cannot continue without the router."
  echo "    - check that the SRX has finished booting"
  echo "    - re-run: ops/lab-connect.sh"
  echo "    - serial console: ops/console.sh srx"
  exit 1
fi
echo

echo "[2/4] EX (switch)"
echo "  Plug in the EX AC power cable; it takes about 3-4 minutes to boot."
read -rp "  Press Enter when the EX is plugged in and booting..."
echo "  Waiting 180 seconds for the EX to boot..."
sleep 180
if ping_ok "$EX_MGMT"; then echo "  EX is UP"; else echo "  EX not responding yet; it may need more time."; fi
echo

echo "[3/4] R740xd (Proxmox and VMs), powered on via iDRAC"
if ! ping_ok "$IDRAC"; then
  echo "  iDRAC not reachable. The R740xd needs AC power connected."
  read -rp "  Press Enter after connecting R740xd power..."
  echo "  Waiting 30s for iDRAC to initialize..."
  sleep 30
fi
# Note: with BIOS "AC Power Recovery" Off, the server stays off after AC is
# restored; this explicit power-up is what starts it.
if ssh "${SSH_OPTS[@]}" -o PubkeyAuthentication=no "$LAB_IDRAC_USER@$IDRAC" "racadm serveraction powerup" 2>/dev/null; then
  echo "  R740xd powering on"
else
  echo "  iDRAC command failed (password, or not reachable)"
fi
echo "  Waiting 180 seconds for Proxmox and VMs to boot..."
sleep 180
echo

echo "[4/4] Verifying lab connectivity..."
while read -r _ name ip _; do
  if ping_ok "$ip"; then s=OK; else s=FAILED; fi
  printf '  %-20s %s\n' "$name" "$s"
done < <(hosts all)

echo
echo "=== Startup complete ==="
echo "  Proxmox web UI: https://$(hosts proxmox | cut -d' ' -f2).$LAB_DOMAIN:8006"
echo "  iDRAC web UI:   https://$(hosts idrac | cut -d' ' -f2).$LAB_DOMAIN"
while read -r _ name _ user; do
  echo "  SSH $name: ssh $user@$name.$LAB_DOMAIN"
done < <(hosts proxmox; hosts vm)
