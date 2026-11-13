# SIMULADOR DO GCP - GOOGLE CLOUD PLATFORM EM FORMATO PODMAN!
- https://github.com/rsdenck/gcp-podman.git
- imagens: ghcr.io/rsdenck/gcp-sim-web
- usar o gh - github cli (ja configurado: rsdenck)
- usar sempre como: rsdenck | piptr@protonmail.com
-----------------------------------------------------------------
- Web GUI réplica do GCP Console: gcp_console_interactive_replica.html
- criar usando o podman!
- imagens com rede propria: 10.124.20.0/24 (rede gcp-net)
- NAO usa mock: containers Podman REAIS sao criados ao provisionar VMs
- API REST compatível com a CLI oficial do Google (gcloud)
- o gcp-podman sera um simulador real do GCP!
- ao deployar ele, e abrir o web GUI, sera exatamente igual ao GCP CONSOLE!
- GUI: http://localhost:8080 (container gcp-sim-web, IP 10.124.20.10)
- API REST: /compute/v1/*, /storage/v1/*, /container/v1/*, /iam/v1/*
- Estado persistente: /var/lib/gcp-sim/
------------
# ZorinOS 18 - Podman Desktop instalado!

## Como construir e deployar (somente /opt/pod/gcp-podman)

1. make network-up      # cria rede gcp-net (10.124.20.0/24)
2. make build           # build da imagem ghcr.io/rsdenck/gcp-sim-web
3. make deploy          # sobe o container web + agente no host
4. Acesse: http://localhost:8080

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

## Comandos úteis

make stop               # para e remove o container web e o agente
make clean              # para, remove container e rede
make test               # build + smoke tests

## Atenção

NUNCA alterar nada em /opt/pod/coroot-podman (arquivos, containers, quadlet, scripts).
Este projeto é independente e separado.
