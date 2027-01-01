# 🤝 Contribuindo com o Teiú

Obrigado pelo interesse em contribuir com o **Teiú**! Toda ajuda é bem-vinda — desde correções de bugs e novas regras de auditoria até melhorias em templates e documentação.

---

## Pré-requisitos

- **Node.js** `>= 18`
- **npm** `>= 9`
- **Git**

---

## Setup do Ambiente Local

```bash
# 1. Faça um fork e clone o repositório
git clone https://github.com/<seu-usuario>/teiu.git
cd teiu

# 2. Instale as dependências
npm install

# 3. Execute os testes e verifique o build
npm test
npm run build
```

Você pode rodar a CLI compilada localmente com:

```bash
node bin/teiu.js --help
node bin/teiu.js habitat ./tests/fixtures/spring-maven
```

---

## Arquitetura do Projeto

O Teiú segue uma arquitetura em camadas desacopladas (princípios SOLID):

```text
src/
├── detectors/     # Apenas inspecionam arquivos e retornam ProjectInfo
├── generators/    # Transformam ProjectInfo em strings (Dockerfile, YAML, dotfiles)
├── templates/     # Templates Handlebars (.hbs) puros e declarativos
├── audit/         # Regras objetivas de auditoria e motor de pontuação (0-10)
├── core/          # Infra compartilhada: logger, errors, signals, file-writer, prompts, template-engine
├── commands/      # Orquestração da CLI (Commander), validação de flags e UX
└── types/         # Contratos TypeScript compartilhados
```

### Diretrizes de Design

- **SRP (Responsabilidade Única)**: detectores não imprimem no terminal; geradores não escrevem no disco (toda escrita passa por `src/core/file-writer.ts`).
- **DRY (Zero Duplicação)**:
  - Reutilize prompts em `src/core/prompt.ts`.
  - Reutilize validações e erros amigáveis em `src/core/errors.ts`.
  - Reutilize utilitários de teste em `tests/test-utils.ts` e parametrize variações com `it.each`.
- **Segurança & Resiliência**:
  - Nunca use `any` sem justificativa; mantenha tipagem estrita.
  - Todo `spawnSync` deve possuir `timeout` explícito.
  - Nunca exponha stack traces crus ao usuário final — lance `TeiuError` com mensagem clara e `hint`.
  - Evite regexes com backtracking superlinear (ReDoS).

---

## Padrão de Commits

Utilizamos **Conventional Commits**:

| Prefixo | Uso | Exemplo |
| --- | --- | --- |
| `feat:` | Nova funcionalidade | `feat(audit): adicionar regra de verificacao de versao pinada no ci` |
| `fix:` | Correção de bug | `fix(detectors): tratar pom.xml sem bloco parent` |
| `refactor:` | Melhoria interna sem mudar comportamento | `refactor(commands): centralizar validacao de flags` |
| `test:` | Adição ou melhoria de testes | `test(e2e): adicionar cenarios de erro amigavel` |
| `docs:` | Documentação | `docs: atualizar referencia de comandos` |
| `chore:` | Tarefas de build, CI ou dependências | `chore: atualizar configuracao do vitest` |

---

## Checklist Antes de Abrir um Pull Request

Execute todos os comandos abaixo e garanta 100% de aprovação:

```bash
# 1. Validação de tipos TypeScript (0 erros)
npm run typecheck

# 2. Linter ESLint (0 erros / warnings)
npm run lint

# 3. Suíte completa de testes + cobertura (>= 70%)
npm run test:coverage

# 4. Build de produção (ESM + declarações .d.ts + cópia de templates)
npm run build
```

### Fluxo de PR

1. Crie uma branch a partir de `develop`:
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feat/minha-melhoria
   ```
2. Implemente sua alteração acompanhada de testes unitários e/ou E2E.
3. Atualize a documentação (`README.md`, `docs/commands.md` ou `docs/templates.md`) se adicionou ou mudou comportamento público.
4. Abra o Pull Request para a branch `develop` descrevendo claramente o problema resolvido, o que foi alterado e como validar.

---

## Reportando Problemas ou Sugerindo Melhorias

Ao abrir uma issue:
- Informe a versão do Teiú (`teiu --version`), versão do Node.js e sistema operacional (`teiu doctor`).
- Descreva os passos para reproduzir e o resultado esperado vs. obtido.
- Se envolver uma stack ou arquivo específico (`pom.xml`, `build.gradle`, `package.json`, `Dockerfile`), inclua um exemplo mínimo anonimizado.
