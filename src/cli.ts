import process from 'node:process';
import { Command, CommanderError } from 'commander';
import { createInitCommand } from './commands/init.js';
import { createHabitatCommand } from './commands/habitat.js';
import { createDoctorCommand } from './commands/doctor.js';
import { createDockerCommand } from './commands/docker.js';
import { createComposeCommand } from './commands/compose.js';
import { createCiCommand } from './commands/ci.js';
import { createAuditCommand } from './commands/audit.js';
import { VERSION } from './core/version.js';
import { checkForUpdates, type UpdateCheckOptions } from './core/update-notifier.js';
import { reportCliError } from './core/errors.js';
import { installSignalHandlers } from './core/signals.js';
import { colors, logger } from './core/logger.js';

export interface CreateCliOptions {
  updateCheckOptions?: UpdateCheckOptions;
}

export function createCli(options: CreateCliOptions = {}): Command {
  const program = new Command();

  program
    .name('teiu')
    .description(`${colors.primary('🦎 Teiú')} — Infra pronta, do jeito certo.`)
    .option('-v, --version', 'Exibe a versão do Teiú e verifica atualizações')
    .helpOption('-h, --help', 'Exibe a ajuda para comandos e opções')
    .configureOutput({
      outputError: (str) => {
        const cleaned = str.replace(/^error:\s*/i, '').trim();
        if (cleaned) {
          logger.error(cleaned);
          logger.hint('Use `teiu --help` para consultar os comandos e opções disponíveis.');
        }
      },
    })
    .action(async (opts: { version?: boolean }) => {
      if (opts.version) {
        console.log(VERSION);
        const update = await checkForUpdates({
          currentVersion: VERSION,
          ...options.updateCheckOptions,
        });
        if (update.hasUpdate && update.latestVersion) {
          logger.updateNotice(VERSION, update.latestVersion);
        }
        return;
      }

      program.outputHelp();
    });

  program.addCommand(createInitCommand());
  program.addCommand(createHabitatCommand());
  program.addCommand(createDoctorCommand());
  program.addCommand(createDockerCommand());
  program.addCommand(createComposeCommand());
  program.addCommand(createCiCommand());
  program.addCommand(createAuditCommand());

  return program;
}

export const program = createCli();

export async function runCli(argv: string[] = process.argv): Promise<void> {
  const uninstallSignals = installSignalHandlers();
  const isJson = argv.includes('--json');

  program.exitOverride();

  try {
    await program.parseAsync(argv);
  } catch (error: unknown) {
    if (error instanceof CommanderError) {
      if (error.exitCode === 0) {
        return;
      }
      process.exitCode = error.exitCode || 1;
      return;
    }

    reportCliError(error, isJson);
  } finally {
    uninstallSignals();
  }
}
