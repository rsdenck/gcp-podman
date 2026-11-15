#!/usr/bin/env bash
set -euo pipefail

STATE_DIR="${GCP_STATE_DIR:-/var/lib/gcp-sim}"
PENDING_DIR="$STATE_DIR/pending"
COMPLETED_DIR="$STATE_DIR/completed"
INSTANCES_DIR="$STATE_DIR/instances"
NETWORKS_DIR="$STATE_DIR/networks"
OPERATIONS_DIR="$STATE_DIR/operations"
CONTROL_DIR="$STATE_DIR/control"
HEARTBEAT="$STATE_DIR/agent.json"
STARTED="$(date -Iseconds)"

mkdir -p "$PENDING_DIR" "$COMPLETED_DIR" "$INSTANCES_DIR" "$NETWORKS_DIR" "$OPERATIONS_DIR" "$CONTROL_DIR"

log() {
  echo "[$(date -Iseconds)] [gcp-agent] $*"
}

_count() {
  find "$1" -maxdepth 1 -name '*.json' 2>/dev/null | wc -l
}

write_heartbeat() {
  local paused="false"
  [ -f "$CONTROL_DIR/paused" ] && paused="true"
  jq -n \
    --arg pid "$$" --arg started "$STARTED" --arg lastSeen "$(date -Iseconds)" \
    --argjson pending "$(_count "$PENDING_DIR")" \
    --argjson completed "$(_count "$COMPLETED_DIR")" \
    --argjson instances "$(_count "$INSTANCES_DIR")" \
    --argjson paused "$paused" \
    '{pid:$pid, started:$started, lastSeen:$lastSeen, pending:$pending, completed:$completed, instances:$instances, paused:$paused}' \
    > "$HEARTBEAT" 2>/dev/null || true
}

_podman() {
  podman "$@" 2>&1
}

_ensure_image() {
  local image="$1"
  if podman image exists "$image" >/dev/null 2>&1; then
    return 0
  fi
  timeout 180 podman pull "$image" >/dev/null 2>&1 || true
}

update_operation_done() {
  local op_name="$1"
  # API returns "operation-<id>" but request id is just <id>
  local op_file="$STATE_DIR/operations/${op_name}.json"
  if [ ! -f "$op_file" ]; then
    op_file="$STATE_DIR/operations/operation-${op_name}.json"
  fi
  if [ -f "$op_file" ]; then
    tmp=$(mktemp)
    jq '.status = "DONE"' "$op_file" > "$tmp" && mv "$tmp" "$op_file" 2>/dev/null || true
    log "Operacao $op_name marcada como DONE"
  else
    log "AVISO: operacao $op_name nao encontrada em $op_file"
  fi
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
  local rc
  # Baixa a imagem primeiro
  _ensure_image "$image"

  # Remove container anterior com o mesmo nome (idempotente)
  podman rm -f "$container_name" >/dev/null 2>&1 || true

  # Roda o container
  podman run -d --name "$container_name" --network host "$image" sleep infinity >/dev/null 2>&1 || rc=$?
  rc=${rc:-0}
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

  # Marca operacao como DONE
  update_operation_done "$req_id"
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
  update_operation_done "$req_id"
}

process_start_instance() {
  local req="$1"
  local name
  name=$(jq -r '.name' "$req")
  log "Iniciando instancia REAL: $name"
  podman start "gcp-vm-${name}" >/dev/null 2>&1 || true
  update_operation_done "$(jq -r '.id' "$req")"
}

process_stop_instance() {
  local req="$1"
  local name
  name=$(jq -r '.name' "$req")
  log "Parando instancia REAL: $name"
  podman stop "gcp-vm-${name}" >/dev/null 2>&1 || true
  update_operation_done "$(jq -r '.id' "$req")"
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
  local rc
  podman rm -f "$container_name" >/dev/null 2>&1 || true
  podman run -d --name "$container_name" --network host --label gcp-service=gke gcr.io/google-containers/pause:3.6 sleep infinity >/dev/null 2>&1 || rc=$?
  rc=${rc:-0}

  local state_file="$INSTANCES_DIR/${name}.json"
  if [ -f "$state_file" ]; then
    local status="RUNNING"
    if [ "$rc" -ne 0 ]; then status="FAILED"; fi
    tmp=$(mktemp)
    jq --arg status "$status" --arg req_id "$req_id" '.status = $status | .id = $req_id' "$state_file" > "$tmp" && mv "$tmp" "$state_file"
  fi
  log "Cluster GKE $name provisionado (rc=$rc)."
  update_operation_done "$req_id"
}

process_delete_gke_cluster() {
  local req="$1"
  local name
  name=$(jq -r '.name' "$req")
  log "Deletando cluster GKE REAL: $name"
  podman rm -f "gcp-gke-${name}" >/dev/null 2>&1 || true
  update_operation_done "$(jq -r '.id' "$req")"
}

process_create_network() {
  local req="$1"
  local name
  name=$(jq -r '.name' "$req")
  log "Criando rede REAL: $name"
  podman network create "$name" >/dev/null 2>&1 || true
  update_operation_done "$(jq -r '.id' "$req")"
}

process_delete_network() {
  local req="$1"
  local name
  name=$(jq -r '.name' "$req")
  log "Deletando rede REAL: $name"
  podman network rm "$name" >/dev/null 2>&1 || true
  update_operation_done "$(jq -r '.id' "$req")"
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
    write_heartbeat
    if [ -f "$CONTROL_DIR/paused" ]; then
      sleep 5
      continue
    fi
    for req in "$PENDING_DIR"/*.json; do
      [ -e "$req" ] || continue
      local action
      action=$(jq -r '.action' "$req" 2>/dev/null || echo "unknown")

      case "$action" in
        create_instance) process_create_instance "$req" ;;
        delete_instance) process_delete_instance "$req" ;;
        start_instance) process_start_instance "$req" ;;
        stop_instance) process_stop_instance "$req" ;;
        create_gke_cluster) process_create_gke_cluster "$req" ;;
        delete_gke_cluster) process_delete_gke_cluster "$req" ;;
        create_network) process_create_network "$req" ;;
        delete_network) process_delete_network "$req" ;;
        *) log "Acao desconhecida: $action" ;;
      esac

      mv "$req" "$COMPLETED_DIR/"
    done
    write_heartbeat
    sleep 5
  done
}

main "$@"
