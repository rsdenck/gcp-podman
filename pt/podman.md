# Podman - gcp-podman

## Pré-requisitos
- ZorinOS 18
- Podman Desktop instalado
- Podman 3.4+ ou Buildah
- Make

## Estrutura do projeto (apenas /opt/pod/gcp-podman)

```
gcp-podman/
├── pt/                          # docs em português
├── containers/gcp-sim-web/      # Containerfile + app.py + static/
│   ├── Containerfile
│   ├── requirements.txt
│   ├── app.py
│   └── static/gcp_console_interactive_replica.html
├── quadlet/gcp-sim-web.container
├── scripts/network.sh           # rede gcp-net (10.124.20.0/24)
├── scripts/deploy.sh            # up/down do container
├── config/                      # (reservado para futuras configs)
├── tests/                       # build-tests.sh, smoke-tests.sh
├── .github/workflows/           # CI/CD
├── Makefile
├── docker-compose.yml
├── README.md
└── LICENSE
```

## Rede dedicada (NÃO tocar em coroot-podman)

Criar rede bridge `gcp-net` com subnet `10.124.20.0/24`:

    make network-up

Ou manualmente:

    podman network create --driver bridge --subnet 10.124.20.0/24 gcp-net

Remover:

    make network-down

## Build da imagem

    make build

Imagem: `ghcr.io/rsdenck/gcp-sim-web:1.0.0` (e `latest`)

## Deploy via Quadlet (systemd / Podman Desktop)

Copie a unidade para o diretório de quadlet do usuário:

    cp quadlet/gcp-sim-web.container ~/.config/containers/systemd/
    systemctl --user daemon-reload
    systemctl --user enable --now podman-gcp-sim-web.service

## Deploy via podman run (scripts)

    make deploy        # sobe container na porta 8080
    make stop          # para e remove
    make clean         # para, remove container e rede

## Acessar o simulador

GUI:  http://localhost:8080
API:  http://localhost:8080/api/v1/...

## Testes

    make test

## Restrição absoluta

NUNCA alterar arquivos, containers, quadlet, scripts ou qualquer coisa dentro de:
/opt/pod/coroot-podman/

Este projeto (gcp-podman) é totalmente independente.
