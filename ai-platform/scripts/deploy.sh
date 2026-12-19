#!/usr/bin/env bash
# Pull the latest main and apply via Docker Compose. Run on the VM after
# pushing changes from a workstation (git-based deploy, as in the original).
set -euo pipefail
cd "$(dirname "$0")/.."

# Paths of the bind-mounted config files, relative to the repository root.
prefix=$(git rev-parse --show-prefix)
litellm_cfg="${prefix}platform/litellm/config.yaml"
caddyfile="${prefix}platform/caddy/Caddyfile"

# `up -d` does NOT recreate a container when only a bind-mounted file changed,
# and `git pull` replaces files via rename, so the container keeps the old
# inode. Restart the affected containers when their files change.
old_litellm=$(git rev-parse "HEAD:$litellm_cfg" 2>/dev/null || echo missing)
old_caddy=$(git rev-parse "HEAD:$caddyfile" 2>/dev/null || echo missing)

echo "==> git pull --ff-only origin main"
git pull --ff-only origin main

new_litellm=$(git rev-parse "HEAD:$litellm_cfg" 2>/dev/null || echo missing)
new_caddy=$(git rev-parse "HEAD:$caddyfile" 2>/dev/null || echo missing)

echo "==> docker compose up -d --remove-orphans"
docker compose up -d --remove-orphans

if [[ "$old_litellm" != "$new_litellm" ]]; then
  echo "==> litellm config changed — restarting litellm"
  docker compose restart litellm
fi
if [[ "$old_caddy" != "$new_caddy" ]]; then
  echo "==> Caddyfile changed — restarting caddy"
  docker compose restart caddy
fi

echo "==> done. compose status:"
docker compose ps --format 'table {{.Service}}\t{{.Status}}'
