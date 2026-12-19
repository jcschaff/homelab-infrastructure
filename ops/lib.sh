# Sourced by the ops scripts. Loads site.yaml values (validated) as LAB_* variables.
# shellcheck shell=bash
OPS_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
_site_env=$(node "$OPS_ROOT/tools/site/cli.ts" env) || exit 2
eval "$_site_env"

# Host keys: accept a key the first time, refuse a changed one.
# (The originals used StrictHostKeyChecking=no.)
# shellcheck disable=SC2034  # used by the scripts that source this file
SSH_OPTS=(-o ConnectTimeout=5 -o StrictHostKeyChecking=accept-new)

ping_ok() { ping -c 1 -t 2 "$1" >/dev/null 2>&1; }

# hosts <role|all>: prints "role name ip user" lines from site.yaml
hosts() {
  printf '%s\n' "$LAB_HOSTS" | while IFS='|' read -r role name ip user; do
    if [ "$1" = all ] || [ "$1" = "$role" ]; then echo "$role $name $ip $user"; fi
  done
}

host_ip() { hosts "$1" | head -1 | cut -d' ' -f3; }
host_user() { hosts "$1" | head -1 | cut -d' ' -f4; }
