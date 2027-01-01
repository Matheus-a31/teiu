import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { registerTempFile, unregisterTempFile } from './signals.js';

function writeAtomically(resolvedPath: string, content: string): void {
  const parentDir = path.dirname(resolvedPath);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }

  const baseName = path.basename(resolvedPath);
  const uniqueSuffix = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const tempPath = path.join(parentDir, `.${baseName}.${uniqueSuffix}.teiu-tmp`);

  registerTempFile(tempPath);
  try {
    fs.writeFileSync(tempPath, content, 'utf-8');
    fs.renameSync(tempPath, resolvedPath);
  } catch (error) {
    if (fs.existsSync(tempPath)) {
      fs.unlinkSync(tempPath);
    }
    throw error;
  } finally {
    unregisterTempFile(tempPath);
  }
}

export interface WriteFileOptions {
  dryRun?: boolean;
  force?: boolean;
  backup?: boolean;
}

export type WriteStatus = 'created' | 'updated' | 'identical' | 'skipped';

export interface WriteFileResult {
  filePath: string;
  fileName: string;
  status: WriteStatus;
  backupPath?: string;
  message: string;
}

export function writeFileWithPolicy(
  targetPath: string,
  content: string,
  options: WriteFileOptions = {},
): WriteFileResult {
  const resolvedPath = path.resolve(targetPath);
  const fileName = path.basename(resolvedPath);
  const { dryRun = false, force = false, backup = true } = options;

  // 1. Modo Dry-Run (apenas simulação)
  if (dryRun) {
    const exists = fs.existsSync(resolvedPath);
    return {
      filePath: resolvedPath,
      fileName,
      status: 'skipped',
      message: exists
        ? `[dry-run] O arquivo ${fileName} seria atualizado`
        : `[dry-run] O arquivo ${fileName} seria criado`,
    };
  }

  // 2. Arquivo não existe: cria diretamente de forma atômica
  if (!fs.existsSync(resolvedPath)) {
    writeAtomically(resolvedPath, content);
    return {
      filePath: resolvedPath,
      fileName,
      status: 'created',
      message: `Arquivo ${fileName} criado com sucesso`,
    };
  }

  // 3. Arquivo já existe: checa idempotência
  const currentContent = fs.readFileSync(resolvedPath, 'utf-8');
  if (currentContent === content) {
    return {
      filePath: resolvedPath,
      fileName,
      status: 'identical',
      message: `Arquivo ${fileName} já está atualizado (idêntico)`,
    };
  }

  // 4. Arquivo existe com conteúdo diferente: requer force
  if (!force) {
    return {
      filePath: resolvedPath,
      fileName,
      status: 'skipped',
      message: `Arquivo ${fileName} já existe. Use --force para sobrescrever`,
    };
  }

  // 5. Sobrescrita atômica com backup
  let backupPath: string | undefined;
  if (backup) {
    backupPath = `${resolvedPath}.teiu-backup`;
    fs.copyFileSync(resolvedPath, backupPath);
  }

  writeAtomically(resolvedPath, content);

  const backupNote = backupPath ? ` (backup salvo em ${path.basename(backupPath)})` : '';
  return {
    filePath: resolvedPath,
    fileName,
    status: 'updated',
    backupPath,
    message: `Arquivo ${fileName} sobrescrito${backupNote}`,
  };
}
