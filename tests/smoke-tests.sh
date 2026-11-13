#!/usr/bin/env bash
set -euo pipefail

IMAGE="${IMAGE:-ghcr.io/rsdenck/gcp-sim-web:1.0.0}"
CONTAINER="gcp-sim-web-smoke-test"
PORT="18080"

echo "=== Smoke test: subindo container temporario ==="
podman rm -f "$CONTAINER" >/dev/null 2>&1 || true
podman run -d --name "$CONTAINER" -p "${PORT}:8080" "$IMAGE" >/dev/null

cleanup() {
  podman rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

sleep 5

echo "=== Health check ==="
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${PORT}/health")
if [ "$HTTP_CODE" != "200" ]; then
  echo "ERRO: /health retornou $HTTP_CODE"
  exit 1
fi
echo "OK /health -> $HTTP_CODE"

echo "=== API services ==="
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${PORT}/api/v1/services")
if [ "$HTTP_CODE" != "200" ]; then
  echo "ERRO: /api/v1/services retornou $HTTP_CODE"
  exit 1
fi
echo "OK /api/v1/services -> $HTTP_CODE"

echo "=== GUI index ==="
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${PORT}/")
if [ "$HTTP_CODE" != "200" ]; then
  echo "ERRO: / retornou $HTTP_CODE"
  exit 1
fi
echo "OK / -> $HTTP_CODE"

echo "=== Smoke tests OK ==="
