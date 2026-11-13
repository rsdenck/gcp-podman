#!/usr/bin/env bash
set -euo pipefail

REGISTRY="${REGISTRY:-ghcr.io/rsdenck}"
VERSION="${VERSION:-1.0.0}"

echo "=== Validando Containerfiles ==="
for cf in containers/*/Containerfile; do
  echo "Verificando: $cf"
  if ! grep -q "USER" "$cf"; then
    echo "ERRO: $ndefine USER nao encontrado em $cf"
    exit 1
  fi
  if ! grep -q "HEALTHCHECK" "$cf"; then
    echo "ERRO: HEALTHCHECK nao encontrado em $cf"
    exit 1
  fi
done

echo "=== Build de imagens ==="
for c in gcp-sim-web; do
  echo "Buildando $c..."
  podman build \
    --build-arg VERSION="$VERSION" \
    -t "$REGISTRY/$c:$VERSION" \
    -f "containers/$c/Containerfile" .
done

echo "=== Build OK ==="
