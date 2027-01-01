import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { VERSION } from './version.js';

export const DEFAULT_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
export const DEFAULT_FETCH_TIMEOUT_MS = 1500;

export interface UpdateCacheData {
  checkedAt: number;
  latestVersion: string;
}

export interface UpdateCheckOptions {
  currentVersion?: string;
  packageName?: string;
  cachePath?: string;
  cacheTtlMs?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  forceCheck?: boolean;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  fromCache: boolean;
}

function parseSemver(version: string): [number, number, number] | null {
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0] ?? '';
  const parts = cleaned.split('.');
  if (parts.length < 2 || parts.length > 3) {
    return null;
  }

  const major = Number.parseInt(parts[0] ?? '', 10);
  const minor = Number.parseInt(parts[1] ?? '', 10);
  const patch = Number.parseInt(parts[2] ?? '0', 10);

  if (Number.isNaN(major) || Number.isNaN(minor) || Number.isNaN(patch)) {
    return null;
  }

  return [major, minor, patch];
}

export function compareSemver(current: string, latest: string): number {
  const a = parseSemver(current);
  const b = parseSemver(latest);
  if (!a || !b) {
    return 0;
  }

  for (let i = 0; i < 3; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) {
      return diff > 0 ? 1 : -1;
    }
  }
  return 0;
}

export function isNewerVersion(current: string, latest: string): boolean {
  return compareSemver(current, latest) < 0;
}

export function getDefaultUpdateCachePath(): string {
  const baseDir = os.homedir() || os.tmpdir();
  return path.join(baseDir, '.cache', 'teiu', 'update-check.json');
}

function readValidCache(cachePath: string, ttlMs: number): string | null {
  try {
    if (!fs.existsSync(cachePath)) {
      return null;
    }
    const raw = fs.readFileSync(cachePath, 'utf-8');
    const data = JSON.parse(raw) as Partial<UpdateCacheData>;
    if (
      typeof data.checkedAt !== 'number' ||
      typeof data.latestVersion !== 'string' ||
      Date.now() - data.checkedAt > ttlMs
    ) {
      return null;
    }
    return data.latestVersion;
  } catch {
    return null;
  }
}

function writeCache(cachePath: string, latestVersion: string): void {
  try {
    const parentDir = path.dirname(cachePath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    const payload: UpdateCacheData = {
      checkedAt: Date.now(),
      latestVersion,
    };
    fs.writeFileSync(cachePath, JSON.stringify(payload), 'utf-8');
  } catch {
    // Falha ao gravar cache não deve interromper o fluxo da CLI
  }
}

export async function checkForUpdates(
  options: UpdateCheckOptions = {},
): Promise<UpdateCheckResult> {
  const currentVersion = options.currentVersion ?? VERSION;
  const packageName = options.packageName ?? 'teiu';
  const cachePath = options.cachePath ?? getDefaultUpdateCachePath();
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  if (!options.forceCheck && (process.env.TEIU_NO_UPDATE_CHECK === '1' || process.env.CI === 'true')) {
    return {
      currentVersion,
      latestVersion: null,
      hasUpdate: false,
      fromCache: false,
    };
  }

  const cachedVersion = readValidCache(cachePath, cacheTtlMs);
  if (cachedVersion) {
    return {
      currentVersion,
      latestVersion: cachedVersion,
      hasUpdate: isNewerVersion(currentVersion, cachedVersion),
      fromCache: true,
    };
  }

  if (typeof fetchFn !== 'function') {
    return {
      currentVersion,
      latestVersion: null,
      hasUpdate: false,
      fromCache: false,
    };
  }

  try {
    const response = await fetchFn(`https://registry.npmjs.org/${encodeURIComponent(packageName)}/latest`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      return {
        currentVersion,
        latestVersion: null,
        hasUpdate: false,
        fromCache: false,
      };
    }

    const body = (await response.json()) as { version?: unknown };
    if (typeof body.version !== 'string' || !body.version.trim()) {
      return {
        currentVersion,
        latestVersion: null,
        hasUpdate: false,
        fromCache: false,
      };
    }

    const latestVersion = body.version.trim();
    writeCache(cachePath, latestVersion);

    return {
      currentVersion,
      latestVersion,
      hasUpdate: isNewerVersion(currentVersion, latestVersion),
      fromCache: false,
    };
  } catch {
    // Offline, timeout ou erro de rede: falha silenciosa
    return {
      currentVersion,
      latestVersion: null,
      hasUpdate: false,
      fromCache: false,
    };
  }
}
