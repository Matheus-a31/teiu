import fs from 'node:fs';
import process from 'node:process';
import { logger } from './logger.js';

const pendingTempFiles = new Set<string>();

export function registerTempFile(filePath: string): void {
  pendingTempFiles.add(filePath);
}

export function unregisterTempFile(filePath: string): void {
  pendingTempFiles.delete(filePath);
}

export function cleanupTempFiles(): void {
  for (const tempPath of pendingTempFiles) {
    try {
      if (fs.existsSync(tempPath)) {
        fs.unlinkSync(tempPath);
      }
    } catch {
      // Ignora falhas durante limpeza de emergência em interrupção
    } finally {
      pendingTempFiles.delete(tempPath);
    }
  }
}

export interface SignalHandlerOptions {
  exit?: (code: number) => void;
  silent?: boolean;
}

export function installSignalHandlers(options: SignalHandlerOptions = {}): () => void {
  const exitFn = options.exit ?? ((code: number) => process.exit(code));
  const silent = Boolean(options.silent);
  let handled = false;

  const createHandler = (signal: 'SIGINT' | 'SIGTERM', exitCode: number) => () => {
    if (handled) {
      return;
    }
    handled = true;

    cleanupTempFiles();

    if (!silent) {
      console.log();
      const label = signal === 'SIGINT' ? 'Ctrl+C' : signal;
      logger.warn(`Operação interrompida (${label}). Nenhum arquivo foi deixado pela metade.`);
    }

    exitFn(exitCode);
  };

  const onSigInt = createHandler('SIGINT', 130);
  const onSigTerm = createHandler('SIGTERM', 143);

  process.on('SIGINT', onSigInt);
  process.on('SIGTERM', onSigTerm);

  return () => {
    process.off('SIGINT', onSigInt);
    process.off('SIGTERM', onSigTerm);
  };
}
