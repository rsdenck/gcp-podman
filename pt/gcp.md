# SIMULADOR DO GCP - GOOGLE CLOUD PLATFORM EM FORMATO PODMAN!
- https://github.com/rsdenck/gcp-podman.git
- usar o gh - github cli
- usar sempre como: rsdenck | piptr@protonmail.com
-----------------------------------------------------------------
- leia as cores e estilos do web gui: gcp_console_interactive_replica.html
- criar usando o podman!
- imagens com rede propria: 10.124.20.0/24 (rede gcp-net)
- todos os serviços do GCP, completamente funcionais (mock REST)!
- o gcp-podman será um simulador real do GCP!
- ao deployar ele, eabrir o web GUI, será exatamente igual ao GCP CONSOLE!
- GUI: http://localhost:8080 (container gcp-sim-web, IP 10.124.20.10)
- API mock: /api/v1/{services|compute/instances|gke/clusters|cloudrun/services|storage/buckets|bigquery/datasets|vertex/models|iam/members}
------------
# ZorinOS 18 - Podman Desktop instalado!

## Como construir e deployar (somente /opt/pod/gcp-podman)

1. make network-up      # cria rede gcp-net (10.124.20.0/24)
2. make build           # build da imagem ghcr.io/rsdenck/gcp-sim-web
3. make deploy          # sobe o container na porta 8080
4. Acesse: http://localhost:8080

## Comandos úteis

make stop               # para e remove o container
make clean              # para, remove container e rede
make test               # build + smoke tests

## Atenção

Nunca alterar nada em /opt/pod/coroot-podman (arquivos, containers, quadlet, scripts).
Este projeto é independente e separado.
