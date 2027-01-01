import path from 'node:path';
import process from 'node:process';
import { Command } from 'commander';
import * as p from '@clack/prompts';
import { generateSpringDocker } from '../generators/docker/spring.js';
import { generateNestDocker } from '../generators/docker/nest.js';
import { generateComposeAndEnv } from '../generators/compose/base.js';
import { generateGithubWorkflow } from '../generators/ci/github.js';
import type { DatabaseType, CacheType } from '../generators/compose/services.js';
import {
  promptDatabase,
  promptCache,
  promptRegistry,
  promptConfirm,
} from '../core/prompt.js';
import { writeFileWithPolicy, type WriteFileResult } from '../core/file-writer.js';
import {
  detectProjectOrFail,
  reportCliError,
  resolveTargetDirectory,
  validateChoice,
} from '../core/errors.js';
import { logger, colors } from '../core/logger.js';

const ALLOWED_PROVIDERS = ['github', 'gitlab', 'none'] as const;
const ALLOWED_DATABASES = ['postgres', 'mysql', 'none'] as const;
const ALLOWED_CACHES = ['redis', 'none'] as const;
const ALLOWED_REGISTRIES = ['ghcr', 'dockerhub', 'ecr'] as const;

export interface InitCommandOptions {
  dir?: string;
  provider?: string;
  db?: string;
  cache?: string;
  registry?: string;
  baseImage?: string;
  force?: boolean;
  dryRun?: boolean;
  yes?: boolean;
  json?: boolean;
}

export function createInitCommand(): Command {
  const init = new Command('init');

  init
    .description('Inicializa a infraestrutura completa do projeto (Dockerfile, Compose, CI/CD e dotfiles)')
    .argument('[caminho]', 'Diretório raiz do projeto')
    .option('-d, --dir <caminho>', 'Diretório raiz do projeto', process.cwd())
    .option('-p, --provider <provider>', 'Provider de CI/CD (github | gitlab | none)')
    .option('--db <tipo>', 'Banco de dados a incluir no compose (postgres | mysql | none)')
    .option('--cache <tipo>', 'Cache a incluir no compose (redis | none)')
    .option(
      '-r, --registry <registry>',
      'Container Registry para push da imagem no CI (ghcr | dockerhub | ecr)',
    )
    .option('--base-image <imagem>', 'Imagem base customizada para o runtime do Docker')
    .option('-f, --force', 'Sobrescreve arquivos existentes criando backup automático', false)
    .option('--dry-run', 'Simula a geração sem escrever arquivos no disco', false)
    .option('-y, --yes', 'Pula confirmações e aceita os padrões recomendados', false)
    .option('--json', 'Retorna o resultado da operação em formato JSON', false)
    .action(async (caminho: string | undefined, options: InitCommandOptions) => {
      try {
        const targetDir = resolveTargetDirectory(caminho, options.dir);
        const validatedProvider = validateChoice(options.provider, ALLOWED_PROVIDERS, '--provider');
        const validatedDb = validateChoice(options.db, ALLOWED_DATABASES, '--db');
        const validatedCache = validateChoice(options.cache, ALLOWED_CACHES, '--cache');
        const validatedRegistry = validateChoice(options.registry, ALLOWED_REGISTRIES, '--registry');

        const info = detectProjectOrFail(targetDir, 'no diretório especificado');

        const isInteractive = !options.yes && Boolean(process.stdin.isTTY) && !options.json;

        let selectedProvider: 'github' | 'gitlab' | 'none' = validatedProvider || 'github';
        let selectedDb: DatabaseType =
          validatedDb || (info.stack === 'spring' ? 'postgres' : 'none');
        let selectedCache: CacheType = validatedCache || 'none';
        let selectedRegistry: 'ghcr' | 'dockerhub' | 'ecr' = validatedRegistry || 'ghcr';

        if (isInteractive) {
          p.intro(colors.primary('🦎 Teiú — Toolkit de Entrega, Infraestrutura e Unificação'));

          if (info.stack === 'spring') {
            const tool = info.spring?.buildTool === 'maven' ? 'Maven' : 'Gradle';
            p.log.success(
              `Stack detectada: Spring Boot ${info.spring?.bootVersion || ''} · Java ${info.spring?.javaVersion || ''} · ${tool}`,
            );
          } else if (info.stack === 'nest') {
            p.log.success(
              `Stack detectada: NestJS · Node ${info.nest?.nodeVersion || '20'} · ${info.nest?.packageManager || 'npm'}`,
            );
          }

          if (info.hasTests) {
            const frameworks = info.testFrameworks?.join(', ') || 'Testes configurados';
            p.log.success(`Testes detectados: ${frameworks}`);
          }

          if (!validatedProvider) {
            const res = await p.select({
              message: 'Qual provider de CI/CD deseja utilizar?',
              options: [
                { value: 'github', label: 'GitHub Actions', hint: 'Recomendado' },
                { value: 'gitlab', label: 'GitLab CI', hint: 'Em breve na v0.2' },
                { value: 'none', label: 'Nenhum' },
              ],
              initialValue: 'github',
            });
            if (p.isCancel(res)) {
              p.cancel('Operação cancelada.');
              return;
            }
            selectedProvider = res as 'github' | 'gitlab' | 'none';
          }

          if (!validatedDb) {
            const res = await promptDatabase(info.stack === 'spring' ? 'postgres' : 'none');
            if (!res) return;
            selectedDb = res;
          }

          if (!validatedCache) {
            const res = await promptCache('none');
            if (!res) return;
            selectedCache = res;
          }

          if (selectedProvider === 'github' && !validatedRegistry) {
            const res = await promptRegistry('ghcr');
            if (!res) return;
            selectedRegistry = res;
          }

          const filesToGenerate = [
            'Dockerfile',
            '.dockerignore',
            'docker-compose.yml',
            '.env.example',
          ];
          if (selectedProvider === 'github') {
            filesToGenerate.push('.github/workflows/ci.yml');
          }

          p.note(
            filesToGenerate.map((f) => ` • ${f}`).join('\n'),
            'Arquivos que serão gerados:',
          );

          const confirmed = await promptConfirm('Confirmar a geração dos arquivos de infraestrutura?');
          if (!confirmed) return;
        }

        const results: WriteFileResult[] = [];
        const writeOpts = { dryRun: options.dryRun, force: options.force, backup: true };

        // 1. Dockerfile & .dockerignore
        const dockerOutput =
          info.stack === 'spring'
            ? generateSpringDocker(info, { baseImage: options.baseImage })
            : generateNestDocker(info, { baseImage: options.baseImage });

        results.push(
          writeFileWithPolicy(path.join(targetDir, 'Dockerfile'), dockerOutput.dockerfile, writeOpts),
          writeFileWithPolicy(path.join(targetDir, '.dockerignore'), dockerOutput.dockerignore, writeOpts),
        );

        // 2. docker-compose.yml & .env.example
        const composePath = path.join(targetDir, 'docker-compose.yml');
        const { composeResult: composeOutput, envExampleContent } = generateComposeAndEnv(
          info,
          targetDir,
          {
            db: selectedDb,
            cache: selectedCache,
            force: options.force,
          },
        );

        results.push(
          writeFileWithPolicy(composePath, composeOutput.content, writeOpts),
          writeFileWithPolicy(path.join(targetDir, '.env.example'), envExampleContent, writeOpts),
        );

        // 3. CI Pipeline
        if (selectedProvider === 'github') {
          const ciOutput = generateGithubWorkflow(info, { registry: selectedRegistry });
          results.push(
            writeFileWithPolicy(path.join(targetDir, ciOutput.targetPath), ciOutput.content, writeOpts),
          );
        } else if (selectedProvider === 'gitlab') {
          logger.warn(
            'Suporte a GitLab CI está planejado para o release v0.2. O pipeline CI não foi gerado.',
          );
        }

        if (options.json) {
          console.log(
            JSON.stringify(
              {
                success: true,
                stack: info.stack,
                provider: selectedProvider,
                db: selectedDb,
                cache: selectedCache,
                registry: selectedRegistry,
                results,
                dryRun: Boolean(options.dryRun),
              },
              null,
              2,
            ),
          );
          return;
        }

        logger.printResults(results, targetDir);

        if (!options.dryRun) {
          logger.nextSteps([
            'docker compose up --build',
            'git add . && git commit -m "chore: infra via Teiú"',
          ]);
        }
      } catch (error: unknown) {
        reportCliError(error, Boolean(options.json));
      }
    });

  return init;
}
