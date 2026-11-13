#!/usr/bin/env bash
set -euo pipefail

REGISTRY="${REGISTRY:-ghcr.io/rsdenck}"
VERSION="${VERSION:-1.0.0}"
IMAGE="gcp-sim-web"
CONTAINER="gcp-sim-web"
NETWORK="gcp-net"
SUBNET="10.124.20.0/24"
IP="10.124.20.10"
PORT="${PORT:-8080}"
STATE_DIR="${GCP_STATE_DIR:-/var/lib/gcp-sim}"
AGENT_LOG="${GCP_AGENT_LOG:-/var/log/gcp-agent.log}"

up() {
  ./scripts/network.sh create

  mkdir -p "$STATE_DIR/instances" "$STATE_DIR/buckets" "$STATE_DIR/networks" "$STATE_DIR/pending" "$STATE_DIR/completed"

  if podman container exists "$CONTAINER" 2>/dev/null; then
    echo "Container '$CONTAINER' ja existe. Removendo..."
    podman rm -f "$CONTAINER" >/dev/null
  fi

  podman run -d \
    --name "$CONTAINER" \
    --network=host \
    -p "${PORT}:8080" \
    --restart always \
    --env GCP_STATE_DIR="$STATE_DIR" \
    --env GCP_PROJECT_ID="prod-core-infra-4012" \
    --env GCP_PROJECT_NUMBER="849201948210" \
    --env GCP_PROJECT_NAME="prod-core-infrastructure" \
    --env GCP_REGION="us-central1" \
    --env GCP_NETWORK_CIDR="10.124.20.0/24" \
    --volume "$STATE_DIR:/var/lib/gcp-sim:Z" \
    "${REGISTRY}/${IMAGE}:${VERSION}"

  echo "Container '$CONTAINER' rodando em http://127.0.0.1:${PORT}."

  # Inicia o agente no host (gerencia containers reais via podman)
  if ! pgrep -f "gcp-agent.sh" >/dev/null 2>&1; then
    nohup ./scripts/gcp-agent.sh > "$AGENT_LOG" 2>&1 &
    echo "Agente gcp-agent iniciado em background (log: $AGENT_LOG)."
  else
    echo "Agente gcp-agent ja esta em execucao."
  fi

  echo "Estado persistente em: $STATE_DIR"
}

down() {
  if podman container exists "$CONTAINER" 2>/dev/null; then
    podman rm -f "$CONTAINER"
    echo "Container '$CONTAINER' parado e removido."
  else
    echo "Container '$CONTAINER' nao esta em execucao."
  fi
  if pgrep -f "gcp-agent.sh" >/dev/null 2>&1; then
    pkill -f "gcp-agent.sh" || true
    echo "Agente gcp-agent parado."
  fi
}

case "${1:-}" in
  up) up ;;
  down) down ;;
  *) echo "Uso: $0 {up|down}"; exit 1 ;;
esac
