import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import {
  TeiuError,
  formatFriendlyError,
  reportCliError,
  resolveTargetDirectory,
  validateChoice,
  detectProjectOrFail,
} from '../../src/core/errors.js';
import { withTempDir } from '../test-utils.js';

describe('Core: errors & input validation', () => {
  it('should preserve metadata for TeiuError instances', () => {
    const err = new TeiuError('Falha customizada', 'INVALID_ARGUMENT', 'Use --db postgres', 2);
    const formatted = formatFriendlyError(err);

    expect(formatted).toEqual({
      code: 'INVALID_ARGUMENT',
      message: 'Falha customizada',
      hint: 'Use --db postgres',
      exitCode: 2,
    });
  });

  it.each([
    ['ENOENT', 'DIRECTORY_NOT_FOUND'],
    ['EACCES', 'PERMISSION_DENIED'],
    ['EPERM', 'PERMISSION_DENIED'],
    ['ENOSPC', 'FILE_IO_ERROR'],
  ] as const)('should map Node errno %s to %s without stack trace', (errno, expectedCode) => {
    const sysErr = Object.assign(new Error('raw system error'), { code: errno });
    const formatted = formatFriendlyError(sysErr);

    expect(formatted.code).toBe(expectedCode);
    expect(formatted.hint).toBeDefined();
    expect(formatted.message).not.toContain('at ');
  });

  it('should handle generic Error and unknown values gracefully', () => {
    const fromError = formatFriendlyError(new Error('Falha genérica'));
    expect(fromError.code).toBe('UNEXPECTED_ERROR');
    expect(fromError.message).toBe('Falha genérica');

    const fromUnknown = formatFriendlyError('texto cru');
    expect(fromUnknown.code).toBe('UNEXPECTED_ERROR');
  });

  it('should report errors in JSON and plain formats setting exitCode', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const prevCode = process.exitCode;

    try {
      reportCliError(new TeiuError('Opção inválida', 'INVALID_ARGUMENT', 'Tente novamente'), true);
      const jsonOut = JSON.parse(String(logSpy.mock.calls[0]?.[0]));
      expect(jsonOut.status).toBe('error');
      expect(jsonOut.code).toBe('INVALID_ARGUMENT');
      expect(jsonOut.hint).toBe('Tente novamente');
      expect(process.exitCode).toBe(1);

      reportCliError(new TeiuError('Erro visual', 'UNSUPPORTED_PROJECT', 'Dica amigável'), false);
      expect(String(errSpy.mock.calls[0]?.[0])).toContain('Erro visual');
    } finally {
      process.exitCode = prevCode;
      logSpy.mockRestore();
      errSpy.mockRestore();
    }
  });

  it('should validate target directories and choices cleanly', async () => {
    await withTempDir('teiu-err-dir-', (tempDir) => {
      expect(resolveTargetDirectory(tempDir)).toBe(path.resolve(tempDir));

      const missingDir = path.join(tempDir, 'nao-existe');
      expect(() => resolveTargetDirectory(missingDir)).toThrow(TeiuError);

      const filePath = path.join(tempDir, 'arquivo.txt');
      fs.writeFileSync(filePath, 'oi', 'utf-8');
      expect(() => resolveTargetDirectory(filePath)).toThrow(TeiuError);

      expect(() => detectProjectOrFail(tempDir, 'no diretório')).toThrow(TeiuError);
    });

    expect(validateChoice('POSTGRES', ['postgres', 'mysql', 'none'] as const, '--db')).toBe('postgres');
    expect(validateChoice(undefined, ['postgres', 'mysql'] as const, '--db')).toBeUndefined();
    expect(() => validateChoice('oracle', ['postgres', 'mysql'] as const, '--db')).toThrow(TeiuError);
  });
});
