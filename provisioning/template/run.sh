#!/usr/bin/env bash
# Run create-cloud-template.sh on the Proxmox host over SSH, with values from site.yaml.
#   provisioning/template/run.sh
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
env_out=$(node "$ROOT/tools/site/cli.ts" env)
eval "$env_out"
echo "Creating template $LAB_TEMPLATE_VMID ($LAB_TEMPLATE_NAME) on $LAB_PROXMOX_FQDN, storage $LAB_TEMPLATE_STORAGE"
# ssh joins its arguments into one remote command line, so quote each one.
args=$(printf '%q ' \
  --vmid "$LAB_TEMPLATE_VMID" --name "$LAB_TEMPLATE_NAME" --storage "$LAB_TEMPLATE_STORAGE" \
  --bridge "$LAB_BRIDGE" --image-url "$LAB_TEMPLATE_IMAGE_URL" --protected "$LAB_PROTECTED_VMIDS")
# shellcheck disable=SC2029  # expanded locally on purpose
ssh "$LAB_PROXMOX_SSH_USER@$LAB_PROXMOX_FQDN" "bash -s -- $args" \
  < "$ROOT/provisioning/template/create-cloud-template.sh"
