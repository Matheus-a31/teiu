import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import {
  registerTempFile,
  unregisterTempFile,
  cleanupTempFiles,
  installSignalHandlers,
} from '../../src/core/signals.js';
import { withTempDir } from '../test-utils.js';

describe('Core: signals & atomic cleanup', () => {
  it('should remove registered temporary files during cleanup', async () => {
    await withTempDir('teiu-signals-', (tempDir) => {
      const tmpA = path.join(tempDir, '.Dockerfile.teiu-tmp');
      const tmpB = path.join(tempDir, '.compose.teiu-tmp');
      fs.writeFileSync(tmpA, 'partial', 'utf-8');
      fs.writeFileSync(tmpB, 'partial', 'utf-8');

      registerTempFile(tmpA);
      registerTempFile(tmpB);
      unregisterTempFile(tmpB);

      cleanupTempFiles();

      expect(fs.existsSync(tmpA)).toBe(false);
      expect(fs.existsSync(tmpB)).toBe(true);
    });
  });

  it('should clean temp files and invoke exit callback on SIGINT', async () => {
    await withTempDir('teiu-sigint-', (tempDir) => {
      const tmpFile = path.join(tempDir, '.partial.teiu-tmp');
      fs.writeFileSync(tmpFile, 'incomplete', 'utf-8');
      registerTempFile(tmpFile);

      const exitMock = vi.fn();
      const uninstall = installSignalHandlers({ exit: exitMock, silent: true });

      try {
        process.emit('SIGINT', 'SIGINT');
        expect(fs.existsSync(tmpFile)).toBe(false);
        expect(exitMock).toHaveBeenCalledWith(130);
      } finally {
        uninstall();
      }
    });
  });
});
