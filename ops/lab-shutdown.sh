#!/usr/bin/env bash
# Gracefully shut down the lab, run from the Mac while connected to the lab.
# Uses IPs, not DNS names: DNS runs on the SRX, which goes down last.
# Order: VMs → Proxmox → R740xd (iDRAC) → EX → SRX
# iDRAC password: export SSHPASS (used with sshpass if installed) or type it.
# shellcheck source=ops/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

echo "=== Lab shutdown ==="
echo
echo "Shutdown order: VMs → Proxmox → R740xd (iDRAC) → EX → SRX"
echo

echo "[1/5] Stopping VMs (last listed first)..."
while read -r _ name ip user; do
  echo "  $name ($ip)..."
  if ssh "${SSH_OPTS[@]}" -n "$user@$ip" "sudo shutdown -h now" 2>/dev/null; then echo "    Shutting down"; else echo "    Unreachable (may already be off)"; fi
done < <(hosts vm | tail -r)
echo "  Waiting 15s for VMs to halt..."
sleep 15

ip=$(host_ip proxmox)
echo "[2/5] Shutting down Proxmox ($ip)..."
if ssh "${SSH_OPTS[@]}" "$(host_user proxmox)@$ip" "shutdown -h now" 2>/dev/null; then echo "    Proxmox shutting down"; else echo "    Unreachable (may already be off)"; fi
echo "  Waiting 30s for Proxmox to halt..."
sleep 30

ip=$(host_ip idrac)
echo "[3/5] Powering off the R740xd via iDRAC ($ip)..."
if [ -n "${SSHPASS:-}" ] && command -v sshpass >/dev/null; then pre=(sshpass -e); else pre=(); fi
# The iDRAC takes only keyboard-interactive logins: a password from SSHPASS or
# typed at a terminal. Tell "unreachable" apart from "could not log in".
if ! ping_ok "$ip"; then
  echo "    iDRAC unreachable"
elif [ ${#pre[@]} -eq 0 ] && ! (: </dev/tty) 2>/dev/null; then
  echo "    Skipped: no terminal to prompt for the iDRAC password (export SSHPASS and install sshpass)"
elif ${pre[@]+"${pre[@]}"} ssh "${SSH_OPTS[@]}" -o PubkeyAuthentication=no "$LAB_IDRAC_USER@$ip" "racadm serveraction graceshutdown" 2>/dev/null; then
  echo "    R740xd powering off"
else
  echo "    iDRAC login or racadm failed (wrong password, or the server is already off)"
fi
echo "    (Not critical: the Proxmox shutdown in step 2 powers the server off.)"
echo "  Waiting 30s for the server to power off..."
sleep 30

ip=$(host_ip ex)
echo "[4/5] Halting the EX switch ($ip)..."
if ssh "${SSH_OPTS[@]}" "$(host_user ex)@$ip" "cli -c 'request system halt'" 2>/dev/null; then echo "    EX halting"; else echo "    Unreachable (may already be off)"; fi
echo "  Waiting 15s for the switch to halt..."
sleep 15

ip=$(host_ip srx)
echo "[5/5] Halting the SRX router ($ip)..."
if ssh "${SSH_OPTS[@]}" "$(host_user srx)@$ip" "cli -c 'request system halt'" 2>/dev/null; then echo "    SRX halting"; else echo "    Unreachable (may already be off)"; fi

echo
echo "=== Shutdown complete ==="
echo "Wait for the devices to halt, then remove AC power:"
echo "  1. R740xd: power LED off (iDRAC stays on until AC is removed)"
echo "  2. EX: MUST unplug AC (fans keep running after halt)"
echo "  3. SRX: unplug AC"
