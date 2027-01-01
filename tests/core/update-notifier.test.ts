import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import {
  compareSemver,
  isNewerVersion,
  checkForUpdates,
} from '../../src/core/update-notifier.js';
import { withTempDir } from '../test-utils.js';

describe('Core: update-notifier', () => {
  it.each([
    ['0.1.0', '0.2.0', -1, true],
    ['0.1.0', '0.1.1', -1, true],
    ['0.1.0', '1.0.0', -1, true],
    ['0.2.0', '0.2.0', 0, false],
    ['1.0.0', '0.9.9', 1, false],
    ['v0.1.0', 'v0.1.2', -1, true],
  ])('should compare semver %s vs %s', (current, latest, expectedCmp, expectedNewer) => {
    expect(compareSemver(current, latest)).toBe(expectedCmp);
    expect(isNewerVersion(current, latest)).toBe(expectedNewer);
  });

  it('should fetch latest version, detect update and persist cache', async () => {
    await withTempDir('teiu-update-', async (tempDir) => {
      const cachePath = path.join(tempDir, 'update-check.json');
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ version: '0.3.0' }),
      });

      const first = await checkForUpdates({
        currentVersion: '0.1.0',
        cachePath,
        fetchFn: fetchMock as unknown as typeof fetch,
        forceCheck: true,
      });

      expect(first).toEqual({
        currentVersion: '0.1.0',
        latestVersion: '0.3.0',
        hasUpdate: true,
        fromCache: false,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fs.existsSync(cachePath)).toBe(true);

      // Segunda chamada deve usar cache sem bater na rede
      const second = await checkForUpdates({
        currentVersion: '0.1.0',
        cachePath,
        fetchFn: fetchMock as unknown as typeof fetch,
        forceCheck: true,
      });

      expect(second.fromCache).toBe(true);
      expect(second.hasUpdate).toBe(true);
      expect(second.latestVersion).toBe('0.3.0');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  it('should fail silently when registry is unreachable or returns non-200', async () => {
    await withTempDir('teiu-update-fail-', async (tempDir) => {
      const cachePath = path.join(tempDir, 'update-check.json');
      const failingFetch = vi.fn().mockRejectedValue(new Error('network down'));

      const offlineResult = await checkForUpdates({
        currentVersion: '0.1.0',
        cachePath,
        fetchFn: failingFetch as unknown as typeof fetch,
        forceCheck: true,
      });

      expect(offlineResult.hasUpdate).toBe(false);
      expect(offlineResult.latestVersion).toBeNull();

      const notFoundFetch = vi.fn().mockResolvedValue({ ok: false, status: 404 });
      const notFoundResult = await checkForUpdates({
        currentVersion: '0.1.0',
        cachePath,
        fetchFn: notFoundFetch as unknown as typeof fetch,
        forceCheck: true,
      });

      expect(notFoundResult.hasUpdate).toBe(false);
      expect(notFoundResult.latestVersion).toBeNull();
    });
  });
});
