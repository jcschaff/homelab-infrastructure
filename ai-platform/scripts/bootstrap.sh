#!/usr/bin/env bash
# First run on the VM: create .env with random secrets, then start the stack
# and pull the default local model.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

echo "=== AI platform bootstrap ==="
for cmd in docker openssl; do
  command -v "$cmd" &>/dev/null || { echo "ERROR: $cmd is required but not installed." >&2; exit 1; }
done
docker compose version &>/dev/null || { echo "ERROR: the docker compose plugin is required." >&2; exit 1; }

if [ ! -f .env ]; then
  echo "Creating .env from .env.example with random secrets..."
  umask 077
  while IFS= read -r line; do
    case "$line" in
      LITELLM_MASTER_KEY=changeme) echo "LITELLM_MASTER_KEY=sk-$(openssl rand -hex 24)" ;;
      *=changeme) echo "${line%%=*}=$(openssl rand -hex 32)" ;;
      *) echo "$line" ;;
    esac
  done < .env.example > .env
  echo
  echo ">>> .env created. Set LAB_DOMAIN (and REMOTE_OLLAMA_BASE_URL if any), add provider"
  echo ">>> API keys if wanted, then re-run this script. <<<"
  exit 0
fi

if grep -q '=changeme$' .env; then
  echo "ERROR: .env still contains 'changeme' values." >&2
  exit 1
fi

echo "Starting services and waiting for health checks..."
docker compose up -d --remove-orphans --wait

echo
echo "Pulling llama3.2:3b (this may take a few minutes)..."
docker compose exec ollama ollama pull llama3.2:3b

domain=$(sed -n 's/^LAB_DOMAIN=//p' .env)
echo
echo "=== Bootstrap complete ==="
echo "  LiteLLM:       http://litellm.$domain"
echo "  Langfuse:      http://langfuse.$domain"
echo "  Open WebUI:    http://chat.$domain"
echo "  MinIO console: http://minio.$domain"
echo
echo "Next steps:"
echo "  1. Open Langfuse, create an account and a project"
echo "  2. Create API keys in the project settings"
echo "  3. Put LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY in .env"
echo "  4. docker compose restart litellm"
