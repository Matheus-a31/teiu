import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { expect, vi } from 'vitest';
import type { Command } from 'commander';

export async function runCliCommand(
  createCmd: () => Command,
  cmdName: string,
  args: string[],
): Promise<string> {
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const prevExitCode = process.exitCode;
  process.exitCode = undefined;
  try {
    const cmd = createCmd();
    await cmd.parseAsync(['node', cmdName, ...args]);
    return [...logSpy.mock.calls, ...errSpy.mock.calls].map((c) => String(c[0] ?? '')).join('\n');
  } finally {
    process.exitCode = prevExitCode;
    logSpy.mockRestore();
    errSpy.mockRestore();
  }
}

export async function runCliCapture(
  createCmd: () => Command,
  cmdName: string,
  args: string[],
): Promise<{ stdout: string; stderr: string; exitCode: number | undefined }> {
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const prevExitCode = process.exitCode;
  process.exitCode = undefined;
  try {
    const cmd = createCmd();
    await cmd.parseAsync(['node', cmdName, ...args]);
    return {
      stdout: logSpy.mock.calls.map((c) => String(c[0] ?? '')).join('\n'),
      stderr: errSpy.mock.calls.map((c) => String(c[0] ?? '')).join('\n'),
      exitCode: typeof process.exitCode === 'number' ? process.exitCode : undefined,
    };
  } finally {
    process.exitCode = prevExitCode;
    logSpy.mockRestore();
    errSpy.mockRestore();
  }
}

export async function withTempDir(
  prefix: string,
  fn: (tempDir: string) => Promise<void> | void,
): Promise<void> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    await fn(tempDir);
  } finally {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

export function assertFilesExist(dir: string, files: string[]): void {
  for (const file of files) {
    expect(fs.existsSync(path.join(dir, file))).toBe(true);
  }
}

export function readTextFile(dir: string, file: string): string {
  return fs.readFileSync(path.join(dir, file), 'utf-8');
}
