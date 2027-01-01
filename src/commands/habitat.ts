import process from 'node:process';
import { Command } from 'commander';
import {
  detectProjectOrFail,
  reportCliError,
  resolveTargetDirectory,
} from '../core/errors.js';
import { logger } from '../core/logger.js';

export function createHabitatCommand(): Command {
  const habitat = new Command('habitat');

  habitat
    .description('Detecta e exibe informações sobre o projeto e a infraestrutura existente')
    .argument('[caminho]', 'Diretório raiz do projeto a ser analisado')
    .option('--json', 'Retorna o resultado em formato JSON')
    .option('-d, --dir <caminho>', 'Diretório raiz do projeto a ser analisado', process.cwd())
    .action((caminho: string | undefined, options: { json?: boolean; dir: string }) => {
      try {
        const targetDir = resolveTargetDirectory(caminho, options.dir);
        const info = detectProjectOrFail(targetDir, 'no diretório informado');

        if (options.json) {
          console.log(JSON.stringify(info, null, 2));
        } else {
          logger.habitat(info);
        }
      } catch (error: unknown) {
        reportCliError(error, Boolean(options.json));
      }
    });

  return habitat;
}
