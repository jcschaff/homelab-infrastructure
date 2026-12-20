#!/usr/bin/env bash
# Connect the Mac to the lab: find the SRX WAN address on the home network
# (by its MAC in the ARP table) and route the management network through it.
# Sourced by lab-startup.sh (sets SRX_IP) or run directly.
#   ops/lab-connect.sh [--find-only]   (--find-only: print the SRX WAN IP; no route change)
set -e
# shellcheck source=ops/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

# macOS arp prints octets without leading zeros (…:99:0); compare normalized.
norm_mac() { tr 'A-F' 'a-f' | awk -F: '{ o=""; for (i=1;i<=NF;i++) { x=$i; if (length(x)==1) x="0" x; o=o (i>1?":":"") x } print o }'; }
SRX_MAC=$(printf '%s' "$LAB_SRX_WAN_MAC" | norm_mac)

arp_lookup() {
  arp -an 2>/dev/null | while read -r _ ip _ mac _; do
    if [ "$(printf '%s' "$mac" | norm_mac)" = "$SRX_MAC" ]; then
      ip=${ip#(}; echo "${ip%)}"; return
    fi
  done
}

# Ping every host address of the home LAN once, in parallel batches, so the
# ARP table learns the SRX. A broadcast ping is not enough: Junos does not
# answer broadcast pings, so the SRX stayed invisible until something sent it
# a unicast packet (found in validation, 2026-12).
sweep() {
  local cidr=$1 base bits a b c d n net i x
  base=${cidr%/*}; bits=${cidr#*/}
  if [ "$bits" -lt 20 ] || [ "$bits" -gt 30 ]; then
    echo "  Home LAN $cidr: the sweep supports /20 to /30" >&2; return 1
  fi
  IFS=. read -r a b c d <<<"$base"
  n=$(( 1 << (32 - bits) ))
  net=$(( ((a << 24) | (b << 16) | (c << 8) | d) & ~(n - 1) & 0xFFFFFFFF ))
  for (( i = 1; i < n - 1; i++ )); do
    x=$(( net + i ))
    ping -c 1 -t 1 "$(( x >> 24 & 255 )).$(( x >> 16 & 255 )).$(( x >> 8 & 255 )).$(( x & 255 ))" >/dev/null 2>&1 &
    if (( i % 128 == 0 )); then wait; fi
  done
  wait
}

find_srx_ip() {
  local ip
  ip=$(arp_lookup)
  if [ -n "$ip" ]; then echo "$ip"; return; fi

  echo "  Sweeping $LAB_WAN_CIDR for the SRX MAC..." >&2
  sweep "$LAB_WAN_CIDR" || return 1
  sleep 1
  ip=$(arp_lookup)
  if [ -n "$ip" ]; then echo "$ip"; return; fi
  echo "  SRX not found via ARP" >&2
  return 1
}

if [ "${1:-}" = --find-only ]; then find_srx_ip; exit $?; fi

echo "Looking for the SRX on the home network..."
SRX_IP=$(find_srx_ip) || true

if [ -z "$SRX_IP" ]; then
  echo
  echo "Could not find the SRX automatically. Check that:"
  echo "  1. the SRX is powered on"
  echo "  2. this Mac is on the home network"
  echo "  3. the SRX WAN port (ge-0/0/0) has a DHCP lease from the home router"
  echo "The SRX WAN address is also in the home router's DHCP lease table (MAC $LAB_SRX_WAN_MAC)."
  echo
  read -rp "Enter the SRX WAN IP manually (or Ctrl+C to cancel): " SRX_IP
  [ -n "$SRX_IP" ] || { echo "No IP entered. Exiting."; exit 1; }
fi
echo "Found the SRX at $SRX_IP"

echo "Enter your Mac sudo password if prompted:"
sudo route delete -net "$LAB_MGMT_CIDR" 2>/dev/null || true
sudo route add -net "$LAB_MGMT_CIDR" "$SRX_IP"

echo
echo "Lab route added: $LAB_MGMT_CIDR via $SRX_IP"
echo
echo "Testing connectivity..."
while read -r role name ip _; do
  [ "$role" = vm ] || [ "$role" = srx ] || [ "$role" = ex ] || [ "$role" = proxmox ] || [ "$role" = idrac ] || continue
  if ping_ok "$ip"; then s=OK; else s=FAILED; fi
  printf '  %-14s %-40s %s\n' "$name" "($name.$LAB_DOMAIN)" "$s"
done < <(hosts all)
