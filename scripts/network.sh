#!/usr/bin/env bash
set -euo pipefail

NETWORK="gcp-net"
SUBNET="10.124.20.0/24"

create() {
  if podman network exists "$NETWORK" 2>/dev/null; then
    echo "Rede '$NETWORK' ja existe."
    exit 0
  fi
  podman network create \
    --driver bridge \
    --subnet "$SUBNET" \
    "$NETWORK"
  echo "Rede '$NETWORK' criada com subnet $SUBNET."
}

remove() {
  if ! podman network exists "$NETWORK" 2>/dev/null; then
    echo "Rede '$NETWORK' nao existe."
    exit 0
  fi
  podman network rm "$NETWORK"
  echo "Rede '$NETWORK' removida."
}

case "${1:-}" in
  create) create ;;
  remove) remove ;;
  *) echo "Uso: $0 {create|remove}"; exit 1 ;;
esac
