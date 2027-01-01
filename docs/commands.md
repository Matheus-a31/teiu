# 📖 Referência Completa de Comandos — Teiú CLI

Este documento detalha todos os comandos, argumentos, flags, exemplos de uso e formatos de saída JSON disponíveis no **Teiú**.

---

## Flags Globais

| Flag | Alias | Descrição |
| --- | --- | --- |
| `--version` | `-v` | Exibe a versão instalada do Teiú e verifica (com cache de 24h) se há uma nova versão no npm |
| `--help` | `-h` | Exibe a ajuda geral ou de um subcomando específico (`teiu <comando> --help`) |

> **Dica:** Para desativar a checagem de nova versão em ambientes offline ou pipelines, defina `TEIU_NO_UPDATE_CHECK=1` (ou `CI=true`).

---

## Comportamento Padrão em Todos os Comandos

- **`[caminho]` e `-d, --dir <caminho>`**: todos os comandos orientados a projeto aceitam o diretório como argumento posicional (`teiu init ./api`) ou via flag (`teiu init --dir ./api`). Quando omitido, usa o diretório atual (`process.cwd()`).
- **`--dry-run`**: simula a geração e exibe o que seria criado/atualizado sem gravar nada no disco.
- **`--force` (`-f`)**: sobrescreve arquivos existentes criando backup automático `<arquivo>.teiu-backup`.
- **`--yes` (`-y`)**: pula todos os prompts interativos e aplica os valores padrão recomendados.
- **`--json`**: imprime a resposta estruturada em JSON (ideal para pipelines de CI/CD e automações).
- **Tratamento de Erros e Sinais**:
  - Entradas inválidas (diretório inexistente, opção fora dos valores aceitos, stack não suportada) retornam erro amigável com dica acionável e código de saída `1` (sem stack trace cru).
  - Interrupções via `Ctrl+C` (`SIGINT`) ou `SIGTERM` limpam arquivos temporários em andamento e encerram com segurança (código `130` / `143`).

---

## `teiu init [caminho]`

Detecta automaticamente a stack do projeto e gera **toda a infraestrutura**: `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.env.example` e `.github/workflows/ci.yml`.

### Opções

| Flag | Valores aceitos | Padrão | Descrição |
| --- | --- | --- | --- |
| `-d, --dir <caminho>` | caminho válido | `process.cwd()` | Diretório raiz do projeto |
| `-p, --provider <provider>` | `github`, `gitlab`, `none` | `github` | Provedor de CI/CD (`gitlab` planejado para v0.2) |
| `--db <tipo>` | `postgres`, `mysql`, `none` | `postgres` (Spring) / `none` (Nest) | Banco de dados no `docker-compose.yml` |
| `--cache <tipo>` | `redis`, `none` | `none` | Serviço de cache no `docker-compose.yml` |
| `-r, --registry <registry>` | `ghcr`, `dockerhub`, `ecr` | `ghcr` | Container Registry utilizado no pipeline de CI |
| `--base-image <imagem>` | ex: `node:20-alpine` | automático por stack | Sobrescreve a imagem base da etapa de runtime |
| `-f, --force` | boolean | `false` | Sobrescreve arquivos existentes com backup |
| `--dry-run` | boolean | `false` | Simula a geração sem escrever arquivos |
| `-y, --yes` | boolean | `false` | Executa sem prompts interativos |
| `--json` | boolean | `false` | Retorna o resultado estruturado em JSON |

### Exemplos

```bash
# Modo interativo na pasta atual
teiu init

# Modo automatizado completo com PostgreSQL + Redis + GHCR
teiu init ./minha-api --yes --db postgres --cache redis --registry ghcr

# Simulação com saída JSON
teiu init --dry-run --yes --json
```

---

## `teiu docker [caminho]`

Gera exclusivamente o `Dockerfile` multi-stage otimizado (usuário não-root, cache de dependências, `HEALTHCHECK`) e o `.dockerignore`.

### Opções

| Flag | Valores aceitos | Padrão | Descrição |
| --- | --- | --- | --- |
| `-d, --dir <caminho>` | caminho válido | `process.cwd()` | Diretório raiz do projeto |
| `--base-image <imagem>` | ex: `eclipse-temurin:21-jre-alpine` | automático | Imagem base customizada para o runtime |
| `--dry-run` | boolean | `false` | Simula a geração sem alterar arquivos |
| `-f, --force` | boolean | `false` | Sobrescreve arquivos existentes criando backup |
| `-y, --yes` | boolean | `false` | Pula confirmação interativa |
| `--json` | boolean | `false` | Retorna resultado em JSON |

### Exemplos

```bash
teiu docker
teiu docker ./backend --yes --base-image eclipse-temurin:21-jre-alpine
teiu docker --force --yes
```

---

## `teiu compose [caminho]`

Gera `docker-compose.yml` e `.env.example`. Se `docker-compose.yml` já existir e `--force` não for passado, o Teiú aplica **merge inteligente**, adicionando apenas os novos serviços solicitados sem apagar configurações customizadas.

### Opções

| Flag | Valores aceitos | Padrão | Descrição |
| --- | --- | --- | --- |
| `-d, --dir <caminho>` | caminho válido | `process.cwd()` | Diretório raiz do projeto |
| `--db <tipo>` | `postgres`, `mysql`, `none` | interativo / `none` | Banco de dados a adicionar |
| `--cache <tipo>` | `redis`, `none` | interativo / `none` | Serviço de cache a adicionar |
| `--dry-run` | boolean | `false` | Simula a geração sem gravar no disco |
| `-f, --force` | boolean | `false` | Sobrescreve completamente o compose com backup |
| `-y, --yes` | boolean | `false` | Pula prompts interativos |
| `--json` | boolean | `false` | Retorna status, serviços mesclados e arquivos em JSON |

### Exemplos

```bash
# Criar compose com PostgreSQL
teiu compose --db postgres --yes

# Adicionar Redis ao docker-compose.yml existente sem perder o PostgreSQL
teiu compose --cache redis --yes
```

---

## `teiu ci [caminho]`

Gera o arquivo de pipeline de CI/CD para o projeto detectado (atualmente `.github/workflows/ci.yml` para GitHub Actions).

### Opções

| Flag | Valores aceitos | Padrão | Descrição |
| --- | --- | --- | --- |
| `-d, --dir <caminho>` | caminho válido | `process.cwd()` | Diretório raiz do projeto |
| `-p, --provider <provider>` | `github`, `gitlab` | `github` | Provedor de CI/CD (`gitlab` previsto para v0.2) |
| `-r, --registry <registry>` | `ghcr`, `dockerhub`, `ecr` | `ghcr` | Container Registry alvo do push Docker |
| `-f, --force` | boolean | `false` | Sobrescreve o workflow existente criando backup |
| `--dry-run` | boolean | `false` | Imprime o YAML gerado sem salvar no disco |
| `-y, --yes` | boolean | `false` | Modo não-interativo |
| `--json` | boolean | `false` | Saída estruturada em JSON |

### Exemplos

```bash
teiu ci --provider github --registry ghcr
teiu ci ./api --registry dockerhub --dry-run
```

---

## `teiu audit [caminho]`

Inspeciona a infraestrutura existente (`Dockerfile`, `.dockerignore` e `.github/workflows/*.yml`), verifica conformidade com regras de segurança e performance, calcula um **Health Score de 0 a 10** e exibe sugestões acionáveis.

### Regras Avaliadas

- **Dockerfile**:
  - `DOCKER_MULTI_STAGE` (*warn*): uso de build multi-estágio.
  - `DOCKER_NON_ROOT` (*critical*): execução com usuário sem privilégios de `root`.
  - `DOCKER_HEALTHCHECK` (*warn*): presença da instrução `HEALTHCHECK`.
  - `DOCKER_DOCKERIGNORE` (*warn*): existência de `.dockerignore`.
  - `DOCKER_SLIM_IMAGE` (*info*): uso de imagem runtime enxuta (`alpine`, `slim`, `distroless`, `jre`).
  - `DOCKER_DEP_CACHE` (*info*): cópia de manifestos antes do código-fonte para aproveitar o cache de camadas.
- **CI/CD (GitHub Actions)**:
  - `CI_CACHE` (*warn*): cache de dependências ou Buildx (`type=gha`).
  - `CI_TESTS` (*critical*): execução de testes automatizados antes do push.
  - `CI_CONDITIONAL_PUSH` (*warn*): push restrito a branches principais (não em Pull Requests).
  - `CI_HARDCODED_SECRETS` (*critical*): ausência de senhas/tokens em texto puro.

### Opções

| Flag | Valores aceitos | Padrão | Descrição |
| --- | --- | --- | --- |
| `-d, --dir <caminho>` | caminho válido | `process.cwd()` | Diretório raiz do projeto |
| `--fix` | boolean | `false` | Regenera `Dockerfile` e `.dockerignore` otimizados com backup |
| `-y, --yes` | boolean | `false` | Aplica `--fix` sem solicitar confirmação |
| `--json` | boolean | `false` | Retorna o relatório completo (`score`, `status`, `summary`, `rules`, `suggestions`) em JSON |

### Exemplos

```bash
# Auditoria visual no diretório atual
teiu audit

# Integração em CI (ex: validar score mínimo com jq)
teiu audit --json

# Corrigir automaticamente Dockerfile ruim (com backup)
teiu audit --fix --yes
```

---

## `teiu habitat [caminho]`

Executa apenas os detectores do Teiú e exibe um resumo estruturado da stack, versões, porta, endpoint de healthcheck e arquivos de infraestrutura existentes.

### Opções

| Flag | Valores aceitos | Padrão | Descrição |
| --- | --- | --- | --- |
| `-d, --dir <caminho>` | caminho válido | `process.cwd()` | Diretório raiz do projeto |
| `--json` | boolean | `false` | Retorna o objeto `ProjectInfo` em JSON |

### Exemplos

```bash
teiu habitat
teiu habitat ./meu-servico --json
```

---

## `teiu doctor`

Verifica os pré-requisitos do ambiente local:

1. **Node.js** (requer `>= 18`)
2. **Git**
3. **Docker CLI**
4. **Docker Daemon** (ativo e respondendo)
5. **Teiú CLI** (versão instalada)

### Opções

| Flag | Valores aceitos | Padrão | Descrição |
| --- | --- | --- | --- |
| `--json` | boolean | `false` | Retorna `{ allOk, checks }` em formato JSON |

### Exemplos

```bash
teiu doctor
teiu doctor --json
```

---

## Formato de Erros em JSON (`--json`)

Quando qualquer comando falha sob `--json`, a saída segue o contrato consistente:

```json
{
  "status": "error",
  "code": "INVALID_ARGUMENT",
  "error": "Valor inválido para --db: \"oracle\".",
  "hint": "Opções aceitas: postgres, mysql, none."
}
```

### Códigos de Erro (`code`)

| Código | Significado |
| --- | --- |
| `INVALID_ARGUMENT` | Flag ou parâmetro com valor fora das opções aceitas |
| `DIRECTORY_NOT_FOUND` | Caminho especificado não existe |
| `UNSUPPORTED_PROJECT` | Diretório não contém projeto Spring Boot ou NestJS reconhecível |
| `PERMISSION_DENIED` | Falta de permissão de leitura/escrita no sistema de arquivos |
| `FILE_IO_ERROR` | Erro de escrita ou disco cheio |
| `UNEXPECTED_ERROR` | Falha genérica não mapeada |
