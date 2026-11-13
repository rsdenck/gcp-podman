#!/usr/bin/env bash
set -euo pipefail

STATE_DIR="${GCP_STATE_DIR:-/var/lib/gcp-sim}"
PENDING_DIR="$STATE_DIR/pending"
COMPLETED_DIR="$STATE_DIR/completed"
INSTANCES_DIR="$STATE_DIR/instances"
NETWORKS_DIR="$STATE_DIR/networks"

mkdir -p "$PENDING_DIR" "$COMPLETED_DIR" "$INSTANCES_DIR" "$NETWORKS_DIR"

log() {
  echo "[$(date -Iseconds)] [gcp-agent] $*"
}

_podman() {
  podman "$@" 2>&1
}

process_create_instance() {
  local req="$1"
  local name zone machine image project req_id status
  name=$(jq -r '.name' "$req")
  zone=$(jq -r '.zone' "$req")
  machine=$(jq -r '.machineType // "e2-medium"' "$req")
  image=$(jq -r '.image // "debian:12"' "$req")
  project=$(jq -r '.project' "$req")
  req_id=$(jq -r '.id' "$req")

  log "Criando instancia REAL: $name (image=$image, zone=$zone)"

  local container_name="gcp-vm-${name}"
  local rc out err
  # Baixa a imagem primeiro
  _podman pull "$image" >/dev/null 2>&1 || true

  # Roda o container
  podman run -d --name "$container_name" --network host "$image" sleep infinity >/dev/null 2>&1
  rc=$?
  if [ "$rc" -eq 0 ]; then
    status="RUNNING"
    log "Instancia $name criada com sucesso (container: $container_name)"
  else
    status="FAILED"
    log "Falha ao criar instancia $name (codigo $rc)"
  fi

  # Atualiza estado
  local state_file="$INSTANCES_DIR/${name}.json"
  if [ -f "$state_file" ]; then
    tmp=$(mktemp)
    jq --arg status "$status" --arg req_id "$req_id" '.status = $status | .id = $req_id' "$state_file" > "$tmp" && mv "$tmp" "$state_file"
  fi
}

process_delete_instance() {
  local req="$1"
  local name project req_id
  name=$(jq -r '.name' "$req")
  project=$(jq -r '.project' "$req")
  req_id=$(jq -r '.id' "$req")

  local container_name="gcp-vm-${name}"
  log "Deletando instancia REAL: $name"
  podman rm -f "$container_name" >/dev/null 2>&1 || true

  local state_file="$INSTANCES_DIR/${name}.json"
  if [ -f "$state_file" ]; then
    rm -f "$state_file"
  fi
  log "Instancia $name deletada."
}

process_create_gke_cluster() {
  local req="$1"
  local name location project req_id
  name=$(jq -r '.name' "$req")
  location=$(jq -r '.location' "$req")
  project=$(jq -r '.project' "$req")
  req_id=$(jq -r '.id' "$req")

  log "Criando cluster GKE REAL: $name (location=$location)"
  local container_name="gcp-gke-${name}"
  podman run -d --name "$container_name" --network host --label gcp-service=gke gcr.io/google-containers/pause:3.6 sleep infinity >/dev/null 2>&1 || true

  local state_file="$INSTANCES_DIR/${name}.json"
  if [ -f "$state_file" ]; then
    tmp=$(mktemp)
    jq --arg req_id "$req_id" '.status = "RUNNING" | .id = $req_id' "$state_file" > "$tmp" && mv "$tmp" "$state_file"
  fi
  log "Cluster GKE $name provisionado."
}

# Garante que a rede gcp-net exista no estado (criada pelo make network-up)
ensure_gcp_net_state() {
  local net_state="$NETWORKS_DIR/gcp-net/meta.json"
  if [ ! -f "$net_state" ]; then
    mkdir -p "$NETWORKS_DIR/gcp-net"
    cat > "$net_state" <<EOF
{
  "name": "gcp-net",
  "id": "gcp-net",
  "subnet": "10.124.20.0/24",
  "driver": "bridge",
  "autoCreateSubnetworks": true,
  "created": "$(date -Iseconds)"
}
EOF
  fi
}

main() {
  log "Iniciando gcp-agent. Estado: $STATE_DIR"
  ensure_gcp_net_state

  while true; do
    for req in "$PENDING_DIR"/*.json; do
      [ -e "$req" ] || continue
      local action
      action=$(jq -r '.action' "$req" 2>/dev/null || echo "unknown")

      case "$action" in
        create_instance) process_create_instance "$req" ;;
        delete_instance) process_delete_instance "$req" ;;
        create_gke_cluster) process_create_gke_cluster "$req" ;;
        *) log "Acao desconhecida: $action" ;;
      esac

      mv "$req" "$COMPLETED_DIR/"
    done
    sleep 5
  done
}

main "$@"
