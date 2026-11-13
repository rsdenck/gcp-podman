REGISTRY ?= ghcr.io/rsdenck
VERSION ?= 1.0.0
ARCH ?= $(shell uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/')

CONTAINERS := gcp-sim-web

.PHONY: all build push network-up network-down deploy stop clean test sbom scan sign help

all: help

help:
	@echo "gcp-podman Makefile"
	@echo ""
	@echo "Targets:"
	@echo "  build       Build all container images"
	@echo "  push        Push all images to GHCR"
	@echo "  network-up  Create the gcp-net network (10.124.20.0/24)"
	@echo "  network-down Remove the gcp-net network"
	@echo "  deploy      Deploy all containers via podman"
	@echo "  stop        Stop and remove all containers"
	@echo "  clean       Remove containers and network"
	@echo "  test        Run build and smoke tests"
	@echo "  sbom        Generate SBOM for all images"
	@echo "  scan        Scan images for vulnerabilities"
	@echo "  sign        Sign all images"
	@echo "  help        Show this help"

build:
	@for c in $(CONTAINERS); do \
		echo "=== Building $$c ==="; \
		podman build \
			--build-arg VERSION=$(VERSION) \
			--build-arg TARGETARCH=$(ARCH) \
			-t $(REGISTRY)/$$c:$(VERSION) \
			-t $(REGISTRY)/$$c:latest \
			-f containers/$$c/Containerfile .; \
	done

push:
	@for c in $(CONTAINERS); do \
		podman push $(REGISTRY)/$$c:$(VERSION); \
	done

network-up:
	@./scripts/network.sh create

network-down:
	@./scripts/network.sh remove

deploy: network-up
	@./scripts/deploy.sh up

stop:
	@./scripts/deploy.sh down

clean: stop
	@./scripts/network.sh remove

test:
	@chmod +x tests/build-tests.sh tests/smoke-tests.sh
	@./tests/build-tests.sh
	@./tests/smoke-tests.sh

sbom:
	@for c in $(CONTAINERS); do \
		syft $(REGISTRY)/$$c:$(VERSION) -o spdx-json > sbom-$$c.spdx.json || true; \
	done

scan:
	@for c in $(CONTAINERS); do \
		trivy image --exit-code 1 --severity HIGH,CRITICAL $(REGISTRY)/$$c:$(VERSION) || true; \
	done

sign:
	@for c in $(CONTAINERS); do \
		cosign sign $(REGISTRY)/$$c:$(VERSION) || true; \
	done
