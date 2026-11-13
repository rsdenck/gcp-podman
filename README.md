gcp-podman
==========

Simulador real do Google Cloud Platform (GCP) executado em Podman,
com interface web réplica do GCP Console e API REST compatível com a CLI `gcloud`.

Repositório: https://github.com/rsdenck/gcp-podman.git
Imagens: ghcr.io/rsdenck/gcp-sim-web

Projeto
-------

O gcp-podman fornece uma imagem OCI (`gcp-sim-web`) que serve a réplica interativa
do GCP Console (`gcp_console_interactive_replica.html`) e uma API REST REAL que
gerencia containers Podman no host. Não há dados mockados: quando você cria uma
VM via GUI ou via `gcloud compute instances create`, um container Podman real é
subido no host.

Tudo roda sobre Podman, gerenciado via `make deploy`, systemd Quadlet ou
`docker-compose.yml`, em uma rede bridge dedicada `gcp-net` com subnet
`10.124.20.0/24`.

Arquitetura
-----------

A rede `gcp-net` (bridge, `10.124.20.0/24`) aloja os componentes:

+--------------+----------------+----------+------------------------+
| Componente   | IP address     | Porta    | Função                 |
+--------------+----------------+----------+------------------------+
| gcp-sim-web  | 10.124.20.10   | 8080     | GUI + API REST real    |
| gcp-agent    | host           | -        | Agente que executa     |
|              |                |          | podman run/rm no host  |
+--------------+----------------+----------+------------------------+

Fluxo:

1. Usuário acessa o GCP Console simulado via navegador (`http://localhost:8080`).
2. A GUI consome a API REST do `gcp-sim-web`.
3. A API escreve solicitações em estado persistente (`/var/lib/gcp-sim/pending`).
4. O `gcp-agent` (rodando no host) lê as solicitações e executa `podman run`
   para criar containers reais (Compute Engine) ou `podman rm` para deletar.
5. Os buckets do Cloud Storage são diretórios reais no disco.

Compatibilidade com a CLI gcloud
--------------------------------

O simulador expõe endpoints compatíveis com a API REST do GCP, permitindo o uso
da CLI oficial `gcloud` apontando para o simulador local.

Configuração:

    # Configurar projeto
    gcloud config set project prod-core-infra-4012

    # Desabilitar credenciais (simulador local)
    gcloud config set auth/disable_credentials true

    # Apontar endpoint do Compute Engine para o simulador
    gcloud config set api_endpoint_overrides/compute http://localhost:8080/

    # (Opcional) Criar configuração dedicada para o simulador
    gcloud config configurations create gcp-podman
    gcloud config configurations activate gcp-podman

Exemplos de uso:

    # Listar instâncias (Compute Engine real)
    gcloud compute instances list

    # Criar uma VM (cria container Podman real no host)
    gcloud compute instances create minha-vm --zone=us-central1-a --machine-type=e2-medium --image=debian:12

    # Deletar uma VM
    gcloud compute instances delete minha-vm --zone=us-central1-a

    # Listar buckets (Cloud Storage real em disco)
    gcloud storage ls

    # Criar um bucket
    gcloud storage gs://meu-bucket/

    # Listar projetos
    gcloud projects list

Acesso ao simulador
-------------------

GUI (GCP Console réplica):

    http://localhost:8080/
    http://<IP-DO-HOST>:8080/

API REST:

    http://localhost:8080/health
    http://localhost:8080/api/v1/version
    http://localhost:8080/api/v1/services
    http://localhost:8080/compute/v1/projects/prod-core-infra-4012/zones/us-central1-a/instances
    http://localhost:8080/storage/v1/b

Componentes suportados
----------------------

- gcp-sim-web: servidor Flask que serve a GUI e a API REST real.
- gcp-agent: script bash no host que gerencia containers Podman reais.

Serviços GCP simulados (API REST):

- Compute Engine (instâncias reais via Podman)
- Cloud Storage (buckets e objetos reais em disco)
- VPC Network (redes)
- GKE (clusters)
- IAM & Admin
- Cloud Resource Manager (projetos)
- E mais de 40 serviços no catálogo da GUI.

Instruções de build
-------------------

Pré-requisitos: Podman (3.4+) ou Buildah, Make, jq.

Clone o repositório:

    git clone https://github.com/rsdenck/gcp-podman.git
    cd gcp-podman

Crie a rede dedicada:

    make network-up

Build da imagem:

    make build

Deploy do container (sobe web + agente):

    make deploy

Acesse o simulador:

    http://localhost:8080/

Parar e limpar:

    make stop
    make clean

Nome das imagens
----------------

Todas as imagens seguem o padrão:

    ghcr.io/rsdenck/gcp-sim-web:<versao>

Imagens publicadas:

    ghcr.io/rsdenck/gcp-sim-web:1.0.0
    ghcr.io/rsdenck/gcp-sim-web:latest

Versionamento
-------------

Versionamento semântico (v1.0.0, v1.1.0). Tags aplicadas a releases do GitHub
e enviadas ao GHCR junto com a tag `latest`.

CI/CD
-----

Pipelines GitHub Actions:

- build.yml: build e push de imagens para o GHCR no push para `main`.
- test.yml: validação de Containerfiles e testes de build/smoke em PRs.
- release.yml: build, scan (Trivy), SBOM (Syft), assinatura (cosign) e
  criação de release no GitHub em tags de versão.

Segurança
---------

- Usuário não-root (diretiva USER no Containerfile).
- Capacidades Linux mínimas.
- Rotulagem SELinux compatível em volumes (`:Z`).
- Namespaces Linux isolados por container.
- Rede dedicada `10.124.20.0/24`.
- Health checks em todos os containers.
- Estado persistente em `/var/lib/gcp-sim`.
- Proveniência de imagem via GitHub Actions.
- Geração de SBOM com Syft.
- Scan de vulnerabilidades com Trivy.
- Assinatura de imagens com cosign.

Referências de deploy
---------------------

- Documentação do Podman: https://docs.podman.io/
- Podman Quadlet: https://docs.podman.io/en/latest/markdown/podman-systemd.unit.5.html
- gcloud CLI: https://cloud.google.com/sdk/docs/install
- GHCR: https://ghcr.io/rsdenck/

Licença
-------

MIT License
