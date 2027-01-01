import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { detectProject } from '../detectors/index.js';
import type { ProjectInfo } from '../types/project.js';
import { logger } from './logger.js';

export type TeiuErrorCode =
  | 'INVALID_ARGUMENT'
  | 'DIRECTORY_NOT_FOUND'
  | 'UNSUPPORTED_PROJECT'
  | 'PERMISSION_DENIED'
  | 'FILE_IO_ERROR'
  | 'UNEXPECTED_ERROR';

export interface FriendlyError {
  code: TeiuErrorCode;
  message: string;
  hint?: string;
  exitCode: number;
}

export class TeiuError extends Error {
  public readonly code: TeiuErrorCode;
  public readonly hint?: string;
  public readonly exitCode: number;

  constructor(
    message: string,
    code: TeiuErrorCode = 'UNEXPECTED_ERROR',
    hint?: string,
    exitCode = 1,
  ) {
    super(message);
    this.name = 'TeiuError';
    this.code = code;
    this.hint = hint;
    this.exitCode = exitCode;
  }
}

interface SystemError extends Error {
  code?: string;
}

function isNodeError(error: unknown): error is SystemError {
  return error instanceof Error && 'code' in error;
}

export function formatFriendlyError(error: unknown): FriendlyError {
  if (error instanceof TeiuError) {
    return {
      code: error.code,
      message: error.message,
      hint: error.hint,
      exitCode: error.exitCode,
    };
  }

  if (isNodeError(error)) {
    if (error.code === 'ENOENT') {
      return {
        code: 'DIRECTORY_NOT_FOUND',
        message: 'Caminho ou arquivo não encontrado.',
        hint: 'Verifique se o diretório informado existe e tente novamente.',
        exitCode: 1,
      };
    }

    if (error.code === 'EACCES' || error.code === 'EPERM') {
      return {
        code: 'PERMISSION_DENIED',
        message: 'Permissão negada ao acessar ou gravar arquivos no diretório.',
        hint: 'Verifique as permissões da pasta ou execute com um usuário autorizado.',
        exitCode: 1,
      };
    }

    if (error.code === 'ENOSPC') {
      return {
        code: 'FILE_IO_ERROR',
        message: 'Espaço em disco insuficiente para gravar os arquivos de infraestrutura.',
        hint: 'Libere espaço em disco e execute o comando novamente.',
        exitCode: 1,
      };
    }
  }

  if (error instanceof Error) {
    return {
      code: 'UNEXPECTED_ERROR',
      message: error.message || 'Ocorreu um erro inesperado ao executar o comando.',
      hint: 'Execute `teiu doctor` para verificar o ambiente ou informe `--help` para ver as opções.',
      exitCode: 1,
    };
  }

  return {
    code: 'UNEXPECTED_ERROR',
    message: 'Ocorreu um erro inesperado ao executar o comando.',
    exitCode: 1,
  };
}

export function reportCliError(error: unknown, json = false): void {
  const friendly = formatFriendlyError(error);

  if (json) {
    console.log(
      JSON.stringify(
        {
          status: 'error',
          code: friendly.code,
          error: friendly.message,
          ...(friendly.hint ? { hint: friendly.hint } : {}),
        },
        null,
        2,
      ),
    );
  } else {
    logger.error(friendly.message);
    if (friendly.hint) {
      logger.hint(friendly.hint);
    }
  }

  process.exitCode = friendly.exitCode;
}

export function resolveTargetDirectory(caminho?: string, dirOption?: string): string {
  const rawDir = caminho || dirOption || process.cwd();
  const targetDir = path.resolve(rawDir);

  if (!fs.existsSync(targetDir)) {
    throw new TeiuError(
      `Diretório não encontrado: ${targetDir}`,
      'DIRECTORY_NOT_FOUND',
      'Informe um caminho válido com `teiu <comando> [caminho]` ou `--dir <caminho>`.',
    );
  }

  if (!fs.statSync(targetDir).isDirectory()) {
    throw new TeiuError(
      `O caminho informado não é um diretório: ${targetDir}`,
      'INVALID_ARGUMENT',
      'Informe a pasta raiz do projeto (onde está o pom.xml, build.gradle ou package.json).',
    );
  }

  return targetDir;
}

export function validateChoice<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  flagName: string,
): T | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  if ((allowed as readonly string[]).includes(normalized)) {
    return normalized as T;
  }

  throw new TeiuError(
    `Valor inválido para ${flagName}: "${value}".`,
    'INVALID_ARGUMENT',
    `Opções aceitas: ${allowed.join(', ')}.`,
  );
}

export function detectProjectOrFail(targetDir: string, contextLabel: string): ProjectInfo {
  const info = detectProject(targetDir);

  if (!info) {
    throw new TeiuError(
      `Nenhum projeto suportado detectado ${contextLabel}.`,
      'UNSUPPORTED_PROJECT',
      'O Teiú suporta projetos Spring Boot (pom.xml / build.gradle) e NestJS (package.json com @nestjs/core).',
    );
  }

  return info;
}
