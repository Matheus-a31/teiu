import path from 'node:path';
import process from 'node:process';
import { Command } from 'commander';
import * as p from '@clack/prompts';
import { generateSpringDocker } from '../generators/docker/spring.js';
import { generateNestDocker } from '../generators/docker/nest.js';
import { writeFileWithPolicy, type WriteFileResult } from '../core/file-writer.js';
import {
  detectProjectOrFail,
  reportCliError,
  resolveTargetDirectory,
} from '../core/errors.js';
import { promptConfirm } from '../core/prompt.js';
import { logger, colors } from '../core/logger.js';

export interface DockerCommandOptions {
  dir?: string;
  dryRun?: boolean;
  force?: boolean;
  yes?: boolean;
  baseImage?: string;
  json?: boolean;
}

export function createDockerCommand(): Command {
  const docker = new Command('docker');

  docker
    .description('Gera Dockerfile multi-stage otimizado e .dockerignore para o projeto')
    .argument('[caminho]', 'Diretório raiz do projeto')
    .option('-d, --dir <caminho>', 'Diretório raiz do projeto', process.cwd())
    .option('--dry-run', 'Simula a geração sem escrever arquivos no disco')
    .option('-f, --force', 'Sobrescreve arquivos existentes criando backup automático')
    .option('-y, --yes', 'Pula confirmações e aceita os padrões')
    .option('--base-image <imagem>', 'Imagem base customizada para a etapa de runtime')
    .option('--json', 'Retorna o resultado da operação em formato JSON')
    .action(async (caminho: string | undefined, options: DockerCommandOptions) => {
      try {
        const targetDir = resolveTargetDirectory(caminho, options.dir);
        const info = detectProjectOrFail(targetDir, 'para geração do Dockerfile');

        const generated =
          info.stack === 'spring'
            ? generateSpringDocker(info, { baseImage: options.baseImage })
            : generateNestDocker(info, { baseImage: options.baseImage });

        // Se não for --yes nem --json nem --dry-run, pede confirmação
        if (!options.yes && !options.json && !options.dryRun) {
          p.intro(colors.primary('🦎 Teiú — Geração de Container Docker'));
          const stackDetails =
            info.stack === 'spring'
              ? `Stack: Spring Boot ${info.spring?.bootVersion}\nJava: ${info.spring?.javaVersion}\nPorta: ${info.port}`
              : `Stack: NestJS\nNode: ${info.nest?.nodeVersion}\nPackage Manager: ${info.nest?.packageManager}\nPorta: ${info.port}`;

          p.note(stackDetails, 'Parâmetros detectados');

          const shouldProceed = await promptConfirm(
            'Deseja gerar o Dockerfile e .dockerignore agora?',
          );
          if (!shouldProceed) {
            return;
          }
        }

        const results: WriteFileResult[] = [
          writeFileWithPolicy(path.join(targetDir, 'Dockerfile'), generated.dockerfile, {
            dryRun: options.dryRun,
            force: options.force,
            backup: true,
          }),
          writeFileWithPolicy(path.join(targetDir, '.dockerignore'), generated.dockerignore, {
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
            'docker build -t app .',
            `docker run -p ${info.port}:${info.port} app`,
          ]);
        }
      } catch (error: unknown) {
        reportCliError(error, Boolean(options.json));
      }
    });

  return docker;
}
