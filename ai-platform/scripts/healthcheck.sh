#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$(dirname "$SCRIPT_DIR")"

RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0m'

check_http() {
    local name="$1" url="$2"
    if curl -sf --max-time 5 "$url" &>/dev/null; then
        echo -e "  ${GREEN}OK${NC}  $name ($url)"
    else
        echo -e "  ${RED}FAIL${NC}  $name ($url)"
    fi
}

check_docker() {
    local name="$1" service="$2"
    local status
    status=$(docker compose ps "$service" --format '{{.Health}}' 2>/dev/null)
    if [ "$status" = "healthy" ]; then
        echo -e "  ${GREEN}OK${NC}  $name"
    else
        echo -e "  ${RED}FAIL${NC}  $name (docker: $status)"
    fi
}

domain=$(sed -n 's/^LAB_DOMAIN=//p' .env)

echo "=== AI platform health ==="
echo "--- internal services ---"
check_docker "PostgreSQL" "postgres"
check_docker "ClickHouse" "clickhouse"
check_docker "Redis"      "redis"
check_docker "MinIO"      "minio"
check_docker "Ollama"     "ollama"
check_docker "LiteLLM"    "litellm"
check_docker "Langfuse"   "langfuse-web"
check_docker "Caddy"      "caddy"
echo ""
echo "--- external endpoints ---"
check_http "LiteLLM"  "http://litellm.$domain/health/liveliness"
check_http "Langfuse" "http://langfuse.$domain/api/public/health"
check_http "MinIO"    "http://minio.$domain"
echo ""

# Show running containers
docker compose ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null || true
