# 🧩 Guia de Templates — Teiú CLI

O Teiú separa estritamente a **lógica de decisão** (TypeScript em `src/generators/`) da **estrutura dos arquivos gerados** (templates [Handlebars](https://handlebarsjs.com/) em `src/templates/`).

---

## Arquitetura do Fluxo de Geração

```text
Detectors (src/detectors/)
   └─> ProjectInfo (src/types/project.ts)
          └─> Generators (src/generators/)
                 └─> Template Engine (src/core/template-engine.ts)
                        └─> Templates .hbs (src/templates/)
                               └─> FileWriter atômico (src/core/file-writer.ts)
```

- **Templates são declarativos**: contêm apenas marcação de apresentação, comentários explicativos para quem lê o artefato gerado e condicionais simples.
- **Generators concentram a lógica**: resolvem imagens base, caminhos de artefatos, flags de registro e montam o objeto de contexto tipado enviado ao template.
- **Snapshot Tests**: cada template possui snapshots em `tests/generators/__snapshots__/` para evitar regressões silenciosas.

---

## Motor de Templates (`src/core/template-engine.ts`)

O Teiú compila templates com `{ noEscape: true }` pois gera arquivos de infraestrutura (`Dockerfile`, `YAML`, `.env`) e não HTML web.

### Helpers Customizados Registrados

| Helper | Assinatura | Exemplo | Resultado |
| --- | --- | --- | --- |
| `eq` | `(eq a b)` | `{{#if (eq buildTool "maven")}}` | Compara igualdade estrita (`===`) |
| `ne` | `(ne a b)` | `{{#if (ne db "none")}}` | Compara diferença estrita (`!==`) |
| `json` | `(json value)` | `{{json config}}` | Serializa objeto em JSON formatado |
| `gh` | `(gh "expr")` | `{{gh "secrets.GITHUB_TOKEN"}}` | Emite `${{ secrets.GITHUB_TOKEN }}` sem colidir com a sintaxe `{{ }}` do Handlebars |

### Resolução de Caminhos (`findTemplatePath`)

Durante o build (`npm run build`), o `tsup.config.ts` copia `src/templates/` para `dist/templates/`. O `findTemplatePath` resolve automaticamente o arquivo tanto em ambiente de desenvolvimento (`src/templates`) quanto no pacote compilado/publicado (`dist/templates`).

---

## Catálogo de Templates

### 1. Dockerfiles (`src/templates/docker/`)

#### `docker/spring.Dockerfile.hbs`
Gerado por [`src/generators/docker/spring.ts`](../src/generators/docker/spring.ts).

| Variável | Tipo | Descrição |
| --- | --- | --- |
| `builderImage` | `string` | Imagem JDK usada na compilação (ex: `eclipse-temurin:21-jdk-alpine`) |
| `runtimeImage` | `string` | Imagem JRE usada no estágio final (ex: `eclipse-temurin:21-jre-alpine`, customizável com `--base-image`) |
| `buildTool` | `'maven' \| 'gradle'` | Ferramenta de build detectada |
| `hasWrapper` | `boolean` | Indica presença de `./mvnw` ou `./gradlew` |
| `isKotlin` | `boolean` | Indica uso de Gradle Kotlin DSL (`build.gradle.kts`) |
| `artifactPath` | `string` | Caminho do `.jar` gerado (`target/*.jar` ou `build/libs/*.jar`) |
| `port` | `number` | Porta HTTP exposta pela aplicação |
| `healthPath` | `string` | Endpoint de verificação de saúde (ex: `/actuator/health`) |

#### `docker/nest.Dockerfile.hbs`
Gerado por [`src/generators/docker/nest.ts`](../src/generators/docker/nest.ts).

| Variável | Tipo | Descrição |
| --- | --- | --- |
| `builderImage` | `string` | Imagem Node usada nas etapas `deps` e `builder` (ex: `node:20-alpine`) |
| `runtimeImage` | `string` | Imagem Node final de produção (customizável com `--base-image`) |
| `packageManager` | `'npm' \| 'pnpm' \| 'yarn'` | Gerenciador detectado pelo lockfile |
| `buildDir` | `string` | Pasta de saída da compilação (padrão `dist`) |
| `entryFile` | `string` | Arquivo de entrada compilado (padrão `dist/main.js`) |
| `port` | `number` | Porta HTTP exposta |
| `healthPath` | `string` | Endpoint de healthcheck |

---

### 2. Pipelines de CI/CD (`src/templates/ci/`)

#### `ci/github-spring.yml.hbs` e `ci/github-nest.yml.hbs`
Gerados por [`src/generators/ci/github.ts`](../src/generators/ci/github.ts).

| Variável | Tipo | Descrição |
| --- | --- | --- |
| `javaVersion` / `nodeVersion` | `string` | Versão do runtime configurada em `setup-java` ou `setup-node` |
| `cacheType` / `packageManager` | `string` | Tipo de cache nativo (`maven`, `gradle`, `npm`, `pnpm`, `yarn`) |
| `isMaven`, `isGradle`, `hasWrapper` | `boolean` | Controle de comando de testes Spring (`mvnw clean verify` / `gradlew check`) |
| `isNpm`, `isPnpm`, `isYarn` | `boolean` | Controle de instalação, lint e testes NestJS |
| `isGhcr`, `isDockerHub`, `isEcr` | `boolean` | Seleciona etapa de login e namespace de imagem do Container Registry |

---

### 3. Dotfiles (`src/templates/dotfiles/`)

#### `dotfiles/dockerignore.hbs`
Mantém o contexto do Docker build enxuto ignorando `.git`, `target/`, `build/`, `dist/`, `node_modules/`, arquivos de IDE, `.env` e backups `*.teiu-backup`.

#### `dotfiles/env.example.hbs`
Gerado por [`src/generators/dotfiles.ts`](../src/generators/dotfiles.ts).

| Variável | Tipo | Descrição |
| --- | --- | --- |
| `port` | `number` | Porta da aplicação |
| `stack` | `'spring' \| 'nest'` | Define `SPRING_PROFILES_ACTIVE` ou `NODE_ENV` |
| `db` | `'postgres' \| 'mysql' \| 'none'` | Inclui variáveis e `DATABASE_URL` do banco selecionado |
| `cache` | `'redis' \| 'none'` | Inclui `REDIS_PORT` e `REDIS_URL` |

---

### 4. Docker Compose e Merge Inteligente (`src/generators/compose/`)

Diferente dos arquivos estáticos, o `docker-compose.yml` é construído como uma árvore YAML estruturada usando a biblioteca `yaml` em [`src/generators/compose/base.ts`](../src/generators/compose/base.ts) e [`src/generators/compose/services.ts`](../src/generators/compose/services.ts).

Isso permite o **merge inteligente**:
1. Se `docker-compose.yml` não existe, o Teiú gera o serviço `app` (com `build`, `ports`, `healthcheck`, `depends_on` condicional por `service_healthy`) mais os serviços escolhidos (`postgres`, `mysql`, `redis`) e seus `volumes`.
2. Se `docker-compose.yml` já existe (e `--force` não foi passado), o Teiú analisa o documento YAML existente, preserva todos os serviços e customizações do usuário, e adiciona apenas os serviços e volumes ainda ausentes.

---

## Como Adicionar um Novo Template

1. Crie o arquivo `.hbs` na subpasta apropriada em `src/templates/`.
2. Crie ou estenda o generator correspondente em `src/generators/`, usando `renderTemplateFile('subpasta/arquivo.hbs', context)`.
3. Mantenha toda lógica condicional complexa no generator TypeScript, passando booleanos simples para o template.
4. Adicione testes unitários e de snapshot em `tests/generators/`.
5. Rode `npm run build` e valide que o arquivo foi copiado para `dist/templates/` e que todos os testes passam (`npm test`).
