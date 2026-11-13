gcp-podman
==========

Simulador real do Google Cloud Platform (GCP) executado em Podman,
com interface web réplica do GCP Console e API mock REST para todos os serviços.

Repositório: https://github.com/rsdenck/gcp-podman.git

Projeto
-------

O gcp-podman fornece uma imagem OCI (`gcp-sim-web`) que serve a réplica interativa
do GCP Console (`gcp_console_interactive_replica.html`) e uma API mock REST com dados
de Compute Engine, GKE, Cloud Run, Cloud Storage, BigQuery, Vertex AI, VPC, IAM,
Billing e mais de 40 serviços do catálogo GCP.

Tudo roda rootless sobre Podman, gerenciado via systemd Quadlet ou `podman run`,
em uma rede bridge dedicada `gcp-net` com subnet `10.124.20.0/24`.

Arquitetura
-----------

A rede `gcp-net` (bridge, `10.124.20.0/24`) aloja o componente:

+--------------+----------------+----------+------------------------+
| Componente   | IP address     | Porta    | Função                 |
+--------------+----------------+----------+------------------------+
| gcp-sim-web  | 10.124.20.10   | 8080     | GUI + API mock REST    |
+--------------+----------------+----------+------------------------+

Fluxo:

1. Usuário acessa o GCP Console simulado via navegador (`http://localhost:8080`).
2. A SPA consome endpoints `/api/v1/*` da mesma imagem (mock de dados GCP).
3. Todos os componentes compartilham a rede isolada `10.124.20.0/24`.

Componentes suportados
----------------------

- gcp-sim-web: servidor Flask/Gunicorn que serve a GUI e a API mock REST.

Instruções de build
-------------------

Pré-requisitos: Podman (3.4+) ou Buildah, Make.

Clone o repositório:

    git clone https://github.com/rsdenck/gcp-podman.git
    cd gcp-podman

Crie a rede dedicada:

    make network-up

Build da imagem:

    make build

Deploy do container:

    make deploy

Acesse o simulador:

    http://localhost:8080

Parar e limpar:

    make stop
    make clean

Nome das imagens
----------------

Todas as imagens seguem o padrão:

    ghcr.io/rsdenck/gcp-sim-web:<versao>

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

- Execução rootless onde possível.
- Usuário não-root (diretiva USER em todo Containerfile).
- Capacidades Linux mínimas.
- Rotulagem SELinux compatível em volumes.
- Sistema de arquivos somente leitura onde suportado.
- Namespaces Linux isolados por container.
- Rede dedicada `10.124.20.0/24`.
- Health checks em todos os containers.
- Desligamento graceful em SIGTERM.
- Proveniência de imagem via GitHub Actions.
- Geração de SBOM com Syft.
- Scan de vulnerabilidades com Trivy.
- Assinatura de imagens com cosign.

Referências de deploy
---------------------

- Documentação do Podman: https://docs.podman.io/
- Podman Quadlet: https://docs.podman.io/en/latest/markdown/podman-systemd.unit.5.html
- GHCR: https://ghcr.io/rsdenck/

Licença
-------

MIT License
