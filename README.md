<div align="center">
<h1>🦎 Teiú</h1>
<img width="104" height="111" alt="Mascote Teiú" src="https://github.com/user-attachments/assets/d458e562-4d4f-4555-b1cd-c7bd9193948c" />

> **"Infra pronta, do jeito certo."**  
> _Toolkit de Entrega, Infraestrutura e Unificação_

[![CI](https://github.com/Matheus-a31/teiu/actions/workflows/ci.yml/badge.svg)](https://github.com/Matheus-a31/teiu/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Node: >=18](https://img.shields.io/badge/node-%3E%3D18-blue.svg)](https://nodejs.org/)

CLI open source que **detecta** sua stack (**Spring Boot** / **NestJS**), **gera** `Dockerfile` multi-stage otimizado + `docker-compose.yml` + pipeline **CI/CD**, e **audita** a infraestrutura existente com score e auto-reparo — tudo em segundos, direto no terminal.

</div>

---

## ⚡ Quick Start

Na raiz do seu projeto Spring Boot ou NestJS, rode sem instalar nada:

```bash
npx teiu init
```

Ou instale globalmente para usar `teiu` em qualquer projeto:

```bash
npm install -g teiu
teiu init
```

> **Modo não-interativo (CI / scripts):**
> ```bash
> npx teiu init --yes --db postgres --cache redis --registry ghcr
> ```

---

## ❓ Por que Teiú?

Configurar infraestrutura em cada projeto novo geralmente significa copiar e colar um `Dockerfile` antigo de outro repositório — trazendo imagens gigantes de 800MB rodando como `root`, sem `HEALTHCHECK`, sem `.dockerignore`, e pipelines de CI lentos sem cache.

O **Teiú** resolve isso com três pilares:

1. **Zero Config Inteligente (`teiu habitat`)**: lê `pom.xml`, `build.gradle(.kts)`, `package.json`, `.nvmrc`, `application.yml` e `main.ts` para descobrir versão do Java/Node, build tool, package manager, porta e endpoint de healthcheck.
2. **Boas Práticas por Padrão (`teiu init`, `docker`, `compose`, `ci`)**:
   - Dockerfiles **multi-stage** com cache de dependências, runtime **Alpine/JRE enxuto**, usuário **não-root** e `HEALTHCHECK`.
   - `docker-compose.yml` com **merge inteligente** (adiciona bancos/cache sem apagar suas customizações).
   - Pipelines **GitHub Actions** com cache nativo (`type=gha`), execução de testes obrigatória e push condicional.
3. **Auditoria com Score e Auto-Reparo (`teiu audit`)**: analisa sua infra atual, atribui uma nota de **0 a 10**, lista sugestões acionáveis e corrige o `Dockerfile` automaticamente com `--fix`.

---

## 🎬 Demonstração

### 1. Inicializando toda a infraestrutura (`teiu init`)

```bash
cd meu-projeto-spring
npx teiu init
```

```text
┌  🦎 Teiú — Toolkit de Entrega, Infraestrutura e Unificação
│
✔  Stack detectada: Spring Boot 3.2.1 · Java 21 · Maven
✔  Testes detectados: JUnit 5, Testcontainers
│
◆  Qual provider de CI/CD deseja utilizar?
│  ● GitHub Actions (Recomendado)
│
◆  Precisa de banco de dados no docker-compose?
│  ● PostgreSQL (postgres:16-alpine)
│
◆  Precisa de cache distribuído no docker-compose?
│  ● Nenhum
│
◆  Qual container registry para push da imagem no CI?
│  ● GitHub Container Registry (GHCR)
│
◇  Arquivos que serão gerados: ────╮
│   • Dockerfile                   │
│   • .dockerignore                │
│   • docker-compose.yml           │
│   • .env.example                 │
│   • .github/workflows/ci.yml     │
├──────────────────────────────────╯

✔ Arquivo Dockerfile criado com sucesso
✔ Arquivo .dockerignore criado com sucesso
✔ Arquivo docker-compose.yml criado com sucesso
✔ Arquivo .env.example criado com sucesso
✔ Arquivo ci.yml criado com sucesso

Pronto! Próximos passos:
  › docker compose up --build
  › git add . && git commit -m "chore: infra via Teiú"
```

### 2. Auditando e corrigindo infra existente (`teiu audit`)

```bash
npx teiu audit
```

```text
🦎 Auditando infraestrutura...

Dockerfile
  ⚠ Sem multi-stage build (imagem final pode conter ferramentas de build pesadas)
  ✗ Executando como root (risco de segurança)
  ⚠ Sem instrução HEALTHCHECK
  ⚠ Sem .dockerignore (contexto de build desnecessariamente grande)

Sugestões:
  • Utilizar multi-stage build separando o estágio de compilação do estágio de runtime.
  • Adicionar USER app ou USER node com privilégios reduzidos.
  • Adicionar HEALTHCHECK para monitoramento de saúde do container em runtime.
  • Adicionar .dockerignore ignorando .git, build, target e node_modules.

Score: 3.8/10 — Crítico — múltiplos problemas de segurança e otimização 🦎
```

Para aplicar as correções automaticamente (com backup em `Dockerfile.teiu-backup`):

```bash
npx teiu audit --fix
```

### 3. Inspecionando o que foi detectado (`teiu habitat`)

```bash
npx teiu habitat
```

```text
🦎 Habitat detectado:

  Stack             Spring Boot 3.2.1
  Java              21
  Build             Maven (mvnw presente)
  Testes            JUnit 5
  Porta             8080
  Health            /actuator/health ✓

  Arquivos de infra existentes:
    Dockerfile           presente
    docker-compose       ausente
    Pipeline CI          presente (github)
```

---

## 🛠️ Comandos da CLI

| Comando | O que faz | Flags principais |
| --- | --- | --- |
| `teiu init [caminho]` | Detecta a stack e gera **toda** a infra (Docker + Compose + CI + dotfiles) | `--db`, `--cache`, `--provider`, `--registry`, `--base-image`, `--dry-run`, `--force`, `--yes`, `--json` |
| `teiu docker [caminho]` | Gera `Dockerfile` multi-stage + `.dockerignore` | `--base-image`, `--dry-run`, `--force`, `--yes`, `--json` |
| `teiu compose [caminho]` | Gera ou faz **merge inteligente** de `docker-compose.yml` + `.env.example` | `--db`, `--cache`, `--dry-run`, `--force`, `--yes`, `--json` |
| `teiu ci [caminho]` | Gera pipeline CI/CD (`.github/workflows/ci.yml`) | `--provider`, `--registry`, `--dry-run`, `--force`, `--yes`, `--json` |
| `teiu audit [caminho]` | Audita `Dockerfile` e CI/CD atribuindo score (0–10) e sugestões | `--fix`, `--yes`, `--json` |
| `teiu habitat [caminho]` | Exibe a stack e metadados detectados no projeto | `--json` |
| `teiu doctor` | Diagnostica ambiente local (Node ≥ 18, Git, Docker CLI & Daemon) | `--json` |
| `teiu --version` | Exibe a versão instalada e avisa quando há nova release no npm | `-v`, `--version` |

> Consulte o guia completo com todas as opções, exemplos e saídas JSON em [`docs/commands.md`](docs/commands.md).

---

## 🧩 Stacks Suportadas

| Stack | Detecção automática | Build / Gerenciador | Recursos gerados |
| --- | --- | --- | --- |
| **Spring Boot** | `pom.xml`, `build.gradle`, `build.gradle.kts`, `application.yml/.properties` | Maven (`mvnw`), Gradle (`gradlew`), Kotlin DSL | Multi-stage JRE Alpine, non-root `app`, Actuator healthcheck, PostgreSQL/MySQL/Redis, GitHub Actions |
| **NestJS** | `package.json` (`@nestjs/core`), `.nvmrc`, `.node-version`, `src/main.ts`, `.env` | `npm`, `pnpm`, `yarn` | Multi-stage 3 etapas (`deps`/`builder`/`runtime`), `USER node`, prune prod, Compose, GitHub Actions |

---

## 🛡️ Segurança e Confiabilidade por Design

- **Nunca sobrescreve sem permissão**: arquivos existentes são preservados, a menos que `--force` seja informado.
- **Backup automático**: ao usar `--force` ou `audit --fix`, o arquivo anterior é salvo como `<arquivo>.teiu-backup`.
- **Escrita atômica e Ctrl+C limpo**: arquivos são gravados via arquivo temporário + rename atômico e limpos automaticamente em caso de `SIGINT`/`SIGTERM` — nenhum arquivo fica pela metade.
- **Idempotência**: executar o mesmo comando duas vezes detecta arquivos idênticos sem gerar ruído.
- **Automação-first**: todos os comandos suportam `--json`, `--yes` e `--dry-run` (quando aplicável), com mensagens de erro claras e sem stack traces crus.

---

## 📚 Documentação

- [📖 Referência completa de comandos e flags](docs/commands.md)
- [🧩 Arquitetura de templates e variáveis Handlebars](docs/templates.md)
- [🤝 Guia de contribuição](CONTRIBUTING.md)

---

## 💻 Desenvolvimento Local

### Pré-requisitos

- Node.js `>= 18`
- npm `>= 9`

### Setup

```bash
git clone https://github.com/Matheus-a31/teiu.git
cd teiu
npm install
```

### Scripts disponíveis

| Script | Descrição |
| --- | --- |
| `npm run build` | Compila TypeScript para ESM em `dist/` e copia os templates `.hbs` |
| `npm run dev` | Compilação contínua em modo watch (`tsup`) |
| `npm test` | Executa toda a suíte de testes unitários, snapshots e E2E (`vitest`) |
| `npm run test:coverage` | Executa testes com relatório de cobertura V8 (limiar mínimo ≥ 70%) |
| `npm run test:watch` | Executa testes em modo interativo |
| `npm run typecheck` | Validação estrita de tipos com `tsc --noEmit` |
| `npm run lint` | Checagem de qualidade e boas práticas com ESLint |
| `npm run format` | Formatação automática com Prettier |

### Testando a CLI localmente

```bash
npm run build
node bin/teiu.js --help
node bin/teiu.js --version
node bin/teiu.js doctor
```

---

## 🤝 Como Contribuir

Contribuições são muito bem-vindas! Leia o [`CONTRIBUTING.md`](CONTRIBUTING.md) para ver o passo a passo de setup, padrões de código (Clean Code & DRY), testes e abertura de Pull Requests.

---

## 📄 Licença

Distribuído sob a licença [MIT](LICENSE).
