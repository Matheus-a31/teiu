import path from 'node:path';
import process from 'node:process';
import { Command } from 'commander';
import { generateGithubWorkflow } from '../generators/ci/github.js';
import { writeFileWithPolicy, type WriteFileResult } from '../core/file-writer.js';
import {
  detectProjectOrFail,
  reportCliError,
  resolveTargetDirectory,
  validateChoice,
} from '../core/errors.js';
import { logger } from '../core/logger.js';

const ALLOWED_PROVIDERS = ['github', 'gitlab'] as const;
const ALLOWED_REGISTRIES = ['ghcr', 'dockerhub', 'ecr'] as const;

export interface CiCommandOptions {
  dir?: string;
  provider?: string;
  registry?: string;
  force?: boolean;
  dryRun?: boolean;
  yes?: boolean;
  json?: boolean;
}

export function createCiCommand(): Command {
  const command = new Command('ci');

  command
    .description('Gera pipeline de CI/CD para seu projeto (GitHub Actions)')
    .argument('[caminho]', 'Diretório do projeto')
    .option('-d, --dir <caminho>', 'Diretório raiz do projeto', process.cwd())
    .option('-p, --provider <provider>', 'Provider de CI/CD (github | gitlab)', 'github')
    .option(
      '-r, --registry <registry>',
      'Container Registry para push da imagem (ghcr | dockerhub | ecr)',
      'ghcr',
    )
    .option('-f, --force', 'Sobrescreve pipeline existente sem confirmação', false)
    .option('--dry-run', 'Exibe o pipeline gerado no terminal sem salvar no disco', false)
    .option('-y, --yes', 'Não interativo, aceita respostas recomendadas', false)
    .option('--json', 'Saída estruturada em JSON', false)
    .action(async (caminho: string | undefined, options: CiCommandOptions) => {
      try {
        const targetDir = resolveTargetDirectory(caminho, options.dir);
        const provider = validateChoice(options.provider, ALLOWED_PROVIDERS, '--provider') ?? 'github';
        const registry = validateChoice(options.registry, ALLOWED_REGISTRIES, '--registry') ?? 'ghcr';
        const project = detectProjectOrFail(targetDir, 'para geração do CI');

        if (provider === 'gitlab') {
          const msg =
            'O suporte ao GitLab CI está planejado para o release v0.2. Atualmente, o Teiú suporta GitHub Actions.';
          if (options.json) {
            console.log(
              JSON.stringify({ error: msg, provider: 'gitlab', status: 'unsupported' }, null, 2),
            );
            return;
          }
          logger.warn(msg);
          return;
        }

        const generated = generateGithubWorkflow(project, { registry });
        const fullTargetPath = path.join(targetDir, generated.targetPath);

        if (options.dryRun) {
          if (options.json) {
            console.log(
              JSON.stringify(
                {
                  dryRun: true,
                  targetPath: generated.targetPath,
                  fullPath: fullTargetPath,
                  content: generated.content,
                },
                null,
                2,
              ),
            );
            return;
          }

          logger.info(`[dry-run] Pipeline GitHub Actions (${generated.targetPath}):\n`);
          console.log(generated.content);
          return;
        }

        const writeResult: WriteFileResult = writeFileWithPolicy(
          fullTargetPath,
          generated.content,
          {
            dryRun: options.dryRun,
            force: options.force,
            backup: true,
          },
        );

        if (options.json) {
          console.log(
            JSON.stringify(
              {
                status: writeResult.status,
                targetPath: generated.targetPath,
                fullPath: fullTargetPath,
                backupPath: writeResult.backupPath,
                provider: 'github',
                registry,
              },
              null,
              2,
            ),
          );
          return;
        }

        logger.printResults([writeResult], targetDir);
      } catch (error: unknown) {
        reportCliError(error, Boolean(options.json));
      }
    });

  return command;
}
