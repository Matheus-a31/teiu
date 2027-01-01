import path from 'node:path';
import process from 'node:process';
import { Command } from 'commander';
import * as p from '@clack/prompts';
import { generateComposeAndEnv } from '../generators/compose/base.js';
import type { DatabaseType, CacheType } from '../generators/compose/services.js';
import { promptDatabase, promptCache } from '../core/prompt.js';
import { writeFileWithPolicy, type WriteFileResult } from '../core/file-writer.js';
import {
  detectProjectOrFail,
  reportCliError,
  resolveTargetDirectory,
  validateChoice,
} from '../core/errors.js';
import { logger, colors } from '../core/logger.js';

const ALLOWED_DATABASES = ['postgres', 'mysql', 'none'] as const;
const ALLOWED_CACHES = ['redis', 'none'] as const;

export interface ComposeCommandOptions {
  dir?: string;
  db?: string;
  cache?: string;
  dryRun?: boolean;
  force?: boolean;
  yes?: boolean;
  json?: boolean;
}

export function createComposeCommand(): Command {
  const compose = new Command('compose');

  compose
    .description('Gera docker-compose.yml e .env.example com suporte a merge inteligente')
    .argument('[caminho]', 'Diretório raiz do projeto')
    .option('-d, --dir <caminho>', 'Diretório raiz do projeto', process.cwd())
    .option('--db <tipo>', 'Banco de dados a incluir (postgres, mysql, none)')
    .option('--cache <tipo>', 'Cache a incluir (redis, none)')
    .option('--dry-run', 'Simula a geração sem escrever arquivos no disco')
    .option('-f, --force', 'Sobrescreve arquivos existentes criando backup automático')
    .option('-y, --yes', 'Pula confirmações e aceita os padrões')
    .option('--json', 'Retorna o resultado da operação em formato JSON')
    .action(async (caminho: string | undefined, options: ComposeCommandOptions) => {
      try {
        const targetDir = resolveTargetDirectory(caminho, options.dir);
        const validatedDb = validateChoice(options.db, ALLOWED_DATABASES, '--db');
        const validatedCache = validateChoice(options.cache, ALLOWED_CACHES, '--cache');
        const info = detectProjectOrFail(targetDir, 'para geração do docker-compose');

        let selectedDb: DatabaseType = validatedDb || 'none';
        let selectedCache: CacheType = validatedCache || 'none';

        // Interativo se não passar flags e não for --yes / --json / --dry-run
        if (!options.yes && !options.json && !options.dryRun && (!validatedDb || !validatedCache)) {
          p.intro(colors.primary('🦎 Teiú — Configuração de Docker Compose'));

          if (!validatedDb) {
            const dbChoice = await promptDatabase('postgres');
            if (!dbChoice) return;
            selectedDb = dbChoice;
          }

          if (!validatedCache) {
            const cacheChoice = await promptCache('none');
            if (!cacheChoice) return;
            selectedCache = cacheChoice;
          }
        }

        // Gera compose e .env.example (com merge inteligente se docker-compose.yml existir)
        const composeFilePath = path.join(targetDir, 'docker-compose.yml');
        const envExamplePath = path.join(targetDir, '.env.example');

        const { composeResult, envExampleContent } = generateComposeAndEnv(info, targetDir, {
          db: selectedDb,
          cache: selectedCache,
          force: options.force,
        });

        const results: WriteFileResult[] = [
          writeFileWithPolicy(composeFilePath, composeResult.content, {
            dryRun: options.dryRun,
            force: options.force || composeResult.isMerged,
            backup: !composeResult.isMerged,
          }),
          writeFileWithPolicy(envExamplePath, envExampleContent, {
            dryRun: options.dryRun,
            force: options.force,
            backup: true,
          }),
        ];

        if (options.json) {
          console.log(
            JSON.stringify(
              {
                success: true,
                isMerged: composeResult.isMerged,
                addedServices: composeResult.addedServices,
                results,
                dryRun: Boolean(options.dryRun),
              },
              null,
              2,
            ),
          );
          return;
        }

        if (composeResult.isMerged) {
          if (composeResult.addedServices.length > 0) {
            logger.success(
              `Merge inteligente aplicado: serviços adicionados ao docker-compose.yml: ${composeResult.addedServices.join(', ')}`,
            );
          } else {
            logger.info('docker-compose.yml já continha todos os serviços solicitados.');
          }
        }

        logger.printResults(results, targetDir);

        if (!options.dryRun) {
          logger.nextSteps(['cp .env.example .env', 'docker compose up --build']);
        }
      } catch (error: unknown) {
        reportCliError(error, Boolean(options.json));
      }
    });

  return compose;
}
