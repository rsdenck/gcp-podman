# Podman - gcp-podman

## Pré-requisitos
- ZorinOS 18
- Podman Desktop instalado
- Podman 3.4+ ou Buildah
- Make
- jq (para o gcp-agent.sh)
- gcloud CLI (opcional, para usar a API via linha de comando)

## Estrutura do projeto (apenas /opt/pod/gcp-podman)

```
gcp-podman/
├── assets/                         # imagens (gcp-console.png)
├── pt/                             # docs em português
├── containers/gcp-sim-web/         # Containerfile + app.py + static/
│   ├── Containerfile
│   ├── requirements.txt
│   ├── app.py                      # API REST real (nao mock)
│   └── static/gcp_console_interactive_replica.html
├── quadlet/gcp-sim-web.container   # unidade systemd / Podman Desktop
├── scripts/network.sh              # rede gcp-net (10.124.20.0/24)
├── scripts/deploy.sh               # up/down do container web + agente
├── scripts/gcp-agent.sh            # agente no host: gerencia containers reais
├── config/                         # (reservado para futuras configs)
├── tests/                          # build-tests.sh, smoke-tests.sh
├── .github/workflows/              # CI/CD
├── Makefile
├── docker-compose.yml
├── README.md
├── LICENSE
└── assets/gcp-console.png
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

## Deploy via make

    make deploy        # sobe container web (porta 8080) + agente no host
    make stop          # para e remove container web e agente
    make clean         # para, remove container e rede

## Deploy via Quadlet (systemd / Podman Desktop)

Copie a unidade para o diretório de quadlet do usuário:

    cp quadlet/gcp-sim-web.container ~/.config/containers/systemd/
    systemctl --user daemon-reload
    systemctl --user enable --now podman-gcp-sim-web.service

## Deploy via podman-compose

    podman-compose up -d

## Usar a CLI gcloud com o simulador

# Configurar projeto
gcloud config set project prod-core-infra-4012

# Desabilitar credenciais (simulador local)
gcloud config set auth/disable_credentials true

# Apontar endpoint do Compute Engine para o simulador
gcloud config set api_endpoint_overrides/compute http://localhost:8080/

# Listar instâncias (reais, containers Podman)
gcloud compute instances list

# Criar uma VM (cria container Podman real no host)
gcloud compute instances create minha-vm --zone=us-central1-a --machine-type=e2-medium --image=debian:12

# Deletar uma VM
gcloud compute instances delete minha-vm --zone=us-central1-a

## Acessar o simulador

GUI:  http://localhost:8080
      http://<IP-DO-HOST>:8080
API:  http://localhost:8080/api/v1/...

## Testes

    make test

## Estado persistente

Todo o estado (instâncias, buckets, pendências) fica em:

    /var/lib/gcp-sim/
    ├── instances/
    ├── buckets/
    ├── networks/
    ├── pending/
    └── completed/

## Restrição absoluta

NUNCA alterar arquivos, containers, quadlet, scripts ou qualquer coisa dentro de:
/opt/pod/coroot-podman/

Este projeto (gcp-podman) é totalmente independente.
