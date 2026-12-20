#!/usr/bin/env bash
# Read-only evidence capture. Runs only "show", "get", "list" and "cat" style
# commands, and writes raw output to the PRIVATE site repo:
#   $HOMELAB_SITE_DIR/captures/<date>/<section>/
# Raw captures contain serials, addresses and password hashes: they are never
# published. Public artifacts are derived from them later, sanitized.
#
#   ops/capture.sh <section>...
#   sections: network   SRX + EX (version, hardware, config, interfaces, logs)
#             idrac     iDRAC/BIOS: power state, AC recovery, SEL, LC log, storage, sensors
#             proxmox   host: versions, VM configs, storage, backups, boots, memory
#             ailab     original AI VM: container images + digests, compose state, models
#             usage     original AI VM: monthly AGGREGATE counts (Langfuse traces, LiteLLM calls)
#             labvm     original containerlab VM: labs directory, containers
#
# A command that fails is recorded (with its exit code) and the capture continues.
# shellcheck source=ops/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
set -uo pipefail

[ $# -gt 0 ] || { sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }
site=$(node "$OPS_ROOT/tools/site/cli.ts" dir) || exit 2
stamp=$(date +%Y-%m-%d)
base="$site/captures/$stamp"
mkdir -p "$base"

# One SSH connection per host (one password prompt for the iDRAC).
ctl=$(mktemp -d /tmp/hlcap.XXXXXX)   # short path: macOS limits socket paths to 104 bytes
trap 'for s in "$ctl"/*; do [ -S "$s" ] && ssh -o ControlPath="$s" -O exit x 2>/dev/null; done; rm -rf "$ctl"' EXIT
MUX=(-o ControlMaster=auto -o "ControlPath=$ctl/%C" -o ControlPersist=120)

n=0
# run <section> <name> <user@host> <remote command> [extra ssh opts...]
run() {
  local section=$1 name=$2 target=$3 cmd=$4; shift 4
  local dir="$base/$section" out rc
  mkdir -p "$dir"
  n=$((n + 1))
  out="$dir/$(printf '%02d' "$n")-$name.txt"
  { echo "# $(date -u +%FT%TZ)  $target"; echo "# \$ $cmd"; echo; } > "$out"
  # shellcheck disable=SC2029  # the command is meant to run remotely as written
  ssh "${SSH_OPTS[@]}" "${MUX[@]}" "$@" "$target" "$cmd" >> "$out" 2>&1
  rc=$?
  printf '%s\t%s\t%s\n' "$rc" "$section/$(basename "$out")" "$cmd" >> "$base/MANIFEST.tsv"
  printf '  [%s] %s\n' "$([ "$rc" -eq 0 ] && echo ok || echo "exit $rc")" "$name"
}

junos() { # junos <section> <role>
  local t; t="$(host_user "$2")@$(host_ip "$2")"
  local cmds=(
    "version|show version"
    "hardware|show chassis hardware"
    "config-set|show configuration | display set"
    "interfaces|show interfaces terse"
    "uptime|show system uptime"
    "alarms|show system alarms"
    "chassis-alarms|show chassis alarms"
    "storage|show system storage"
    "messages|show log messages | last 400"
  )
  [ "$2" = srx ] && cmds+=("dhcp-client|show dhcp client binding" "dns-proxy|show system services dns-proxy statistics")
  [ "$2" = ex ] && cmds+=("vlans|show vlans" "switching|show ethernet-switching interface")
  local c
  for c in "${cmds[@]}"; do
    run "$1" "$2-${c%%|*}" "$t" "cli -c \"${c#*|} | no-more\""
  done
}

section_idrac() {
  local t; t="$LAB_IDRAC_USER@$(host_ip idrac)"
  local o=(-o PubkeyAuthentication=no)
  local c
  for c in \
    "powerstatus|racadm serveraction powerstatus" \
    "sysinfo|racadm getsysinfo" \
    "ac-power-recovery|racadm get BIOS.SysSecurity.AcPwrRcvry" \
    "sensors|racadm getsensorinfo" \
    "server-power|racadm get System.ServerPwr" \
    "sel|racadm getsel" \
    "lclog|racadm lclog view -n 2000" \
    "controllers|racadm storage get controllers -o" \
    "vdisks|racadm storage get vdisks -o" \
    "pdisks|racadm storage get pdisks -o"; do
    run idrac "${c%%|*}" "$t" "${c#*|}" "${o[@]}"
  done
}

section_proxmox() {
  local t; t="$(host_user proxmox)@$(host_ip proxmox)"
  local c
  for c in \
    "pveversion|pveversion -v" \
    "uptime|hostname; uptime" \
    "qm-list|qm list" \
    "qm-config|for id in \$(qm list | awk 'NR>1{print \$1}'); do echo \"=== VM \$id\"; qm config \$id; done" \
    "pct-list|pct list" \
    "storage-status|pvesm status" \
    "storage-cfg|cat /etc/pve/storage.cfg" \
    "storage-content|for s in \$(pvesm status | awk 'NR>1{print \$1}'); do echo \"=== \$s\"; pvesm list \$s; done" \
    "lvm|vgs; echo; lvs" \
    "network|cat /etc/network/interfaces" \
    "backup-jobs|cat /etc/pve/jobs.cfg; echo; pvesh get /cluster/backup --output-format json-pretty" \
    "snippets|ls -la /var/lib/vz/snippets" \
    "boots|journalctl --list-boots --no-pager | tail -60" \
    "last|last -x | head -100" \
    "cpu-memory|lscpu; echo; free -g; echo; dmidecode -t memory | grep -E 'Size|Locator|Speed|Type:' | grep -v 'No Module'" \
    "disks|df -h; echo; lsblk"; do
    run proxmox "${c%%|*}" "$t" "${c#*|}"
  done
}

vm_target() { # vm_target <name> → user@ip from site.yaml hosts
  hosts vm | awk -v n="$1" '$2==n{print $4"@"$3}'
}

section_ailab() {
  local t; t=$(vm_target ailab)
  local c
  for c in \
    "uptime|hostname; uptime; df -h /" \
    "docker-version|docker version" \
    "images-digests|docker image ls --digests --format 'table {{.Repository}}\t{{.Tag}}\t{{.Digest}}\t{{.ID}}\t{{.CreatedAt}}'" \
    "containers|docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'" \
    "container-images|docker inspect --format '{{.Name}} {{.Config.Image}} {{.Image}}' \$(docker ps -aq --filter label=com.docker.compose.project.working_dir)" \
    "compose-dir|docker inspect --format '{{index .Config.Labels \"com.docker.compose.project.working_dir\"}}' \$(docker ps -aq --filter label=com.docker.compose.project.working_dir) | sort -u" \
    "compose-git|cd \"\$(docker inspect --format '{{index .Config.Labels \"com.docker.compose.project.working_dir\"}}' \$(docker ps -aq --filter label=com.docker.compose.project.working_dir) | sort -u | head -1)\" && git log -3 --format='%h %ad %s' --date=short && git status --short" \
    "ollama-models|docker exec \$(docker ps -qf name=ollama) ollama list"; do
    run ailab "${c%%|*}" "$t" "${c#*|}"
  done
}

section_usage() {
  local t; t=$(vm_target ailab)
  local cd_compose="cd \"\$(docker inspect --format '{{index .Config.Labels \"com.docker.compose.project.working_dir\"}}' \$(docker ps -aq --filter label=com.docker.compose.project.working_dir) | sort -u | head -1)\""
  run usage "langfuse-traces-by-month" "$t" \
    "$cd_compose && docker compose exec -T clickhouse sh -c 'clickhouse-client --password \"\$CLICKHOUSE_PASSWORD\" --query \"SELECT toStartOfMonth(timestamp) AS month, count() AS traces FROM traces GROUP BY month ORDER BY month FORMAT PrettyCompact\"'"
  run usage "litellm-calls-by-month" "$t" \
    "$cd_compose && docker compose exec -T postgres sh -c 'psql -U \"\$POSTGRES_USER\" -d litellm -c \"SELECT extract(year FROM \\\"startTime\\\")::int AS year, extract(month FROM \\\"startTime\\\")::int AS month, model, count(*) AS calls, round(sum(spend)::numeric, 2) AS spend_usd FROM \\\"LiteLLM_SpendLogs\\\" GROUP BY 1, 2, 3 ORDER BY 1, 2, 4 DESC\"'"
}

section_labvm() {
  local t; t=$(vm_target containerlab)
  run labvm "uptime" "$t" "hostname; uptime; df -h /"
  run labvm "labs" "$t" "ls -la ~/labs 2>&1; find ~/labs -maxdepth 2 -name '*.clab.y*ml' 2>/dev/null"
  run labvm "containers" "$t" "docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'"
}

for s in "$@"; do
  echo "== $s → $base/$s"
  case "$s" in
    network) junos network srx; junos network ex ;;
    idrac) section_idrac ;;
    proxmox) section_proxmox ;;
    ailab) section_ailab ;;
    usage) section_usage ;;
    labvm) section_labvm ;;
    *) echo "unknown section: $s" >&2; exit 2 ;;
  esac
done
echo "Done. Manifest: $base/MANIFEST.tsv (exit code, file, command)"
