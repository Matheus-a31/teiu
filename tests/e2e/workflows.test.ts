import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi } from 'vitest';
import { createCli } from '../../src/cli.js';
import { VERSION } from '../../src/core/version.js';
import {
  runCliCommand,
  runCliCapture,
  withTempDir,
  assertFilesExist,
  readTextFile,
} from '../test-utils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesDir = path.resolve(__dirname, '../fixtures');

describe('E2E: Full CLI workflows (docker, compose, ci, audit, habitat, version & errors)', () => {
  it.each([
    ['Spring Boot Maven', 'spring-maven', 'spring', 'actions/setup-java@v4'],
    ['NestJS pnpm', 'nest-pnpm', 'nest', 'actions/setup-node@v4'],
  ])(
    'should run incremental flow habitat -> docker -> compose -> ci -> audit on %s',
    async (_, fixtureName, expectedStack, expectedCiAction) => {
      await withTempDir(`teiu-e2e-flow-${fixtureName}-`, async (tempDir) => {
        fs.cpSync(path.join(fixturesDir, fixtureName), tempDir, { recursive: true });

        // 1. teiu habitat --json
        const habitatOut = await runCliCommand(createCli, 'teiu', ['habitat', tempDir, '--json']);
        const habitat = JSON.parse(habitatOut);
        expect(habitat.stack).toBe(expectedStack);
        expect(habitat.existing.dockerfile).toBe(false);

        // 2. teiu docker --yes
        await runCliCommand(createCli, 'teiu', ['docker', tempDir, '--yes']);
        assertFilesExist(tempDir, ['Dockerfile', '.dockerignore']);

        // 3. teiu compose --db postgres --yes, depois merge inteligente com --cache redis
        await runCliCommand(createCli, 'teiu', ['compose', tempDir, '--db', 'postgres', '--yes']);
        assertFilesExist(tempDir, ['docker-compose.yml', '.env.example']);
        expect(readTextFile(tempDir, 'docker-compose.yml')).toContain('postgres:');

        await runCliCommand(createCli, 'teiu', ['compose', tempDir, '--cache', 'redis', '--yes']);
        const mergedCompose = readTextFile(tempDir, 'docker-compose.yml');
        expect(mergedCompose).toContain('postgres:');
        expect(mergedCompose).toContain('redis:');

        // 4. teiu ci --provider github --registry ghcr
        await runCliCommand(createCli, 'teiu', ['ci', tempDir, '--provider', 'github', '--registry', 'ghcr']);
        assertFilesExist(tempDir, ['.github/workflows/ci.yml']);
        expect(readTextFile(tempDir, '.github/workflows/ci.yml')).toContain(expectedCiAction);

        // 5. teiu audit --json valida que toda infra gerada atinge score 10/10
        const auditOut = await runCliCommand(createCli, 'teiu', ['audit', tempDir, '--json']);
        const audit = JSON.parse(auditOut);
        expect(audit.score).toBe(10);
        expect(audit.status).toBe('excellent');
        expect(audit.summary.failed).toBe(0);
      });
    },
  );

  it('should audit a bad Dockerfile, auto-fix with backup and reach score 10/10', async () => {
    await withTempDir('teiu-e2e-audit-fix-', async (tempDir) => {
      fs.cpSync(path.join(fixturesDir, 'spring-gradle'), tempDir, { recursive: true });
      fs.copyFileSync(
        path.join(fixturesDir, 'audit-bad-docker', 'Dockerfile'),
        path.join(tempDir, 'Dockerfile'),
      );

      const beforeJson = await runCliCommand(createCli, 'teiu', ['audit', tempDir, '--json']);
      const before = JSON.parse(beforeJson);
      expect(before.score).toBeLessThan(5);
      expect(before.summary.failed).toBeGreaterThanOrEqual(4);

      await runCliCommand(createCli, 'teiu', ['audit', tempDir, '--fix', '--yes']);
      assertFilesExist(tempDir, ['Dockerfile', 'Dockerfile.teiu-backup', '.dockerignore']);

      const afterJson = await runCliCommand(createCli, 'teiu', ['audit', tempDir, '--json']);
      const after = JSON.parse(afterJson);
      expect(after.score).toBe(10);
      expect(after.status).toBe('excellent');
    });
  });

  it('should display version and update notice on --version when newer release exists', async () => {
    await withTempDir('teiu-e2e-version-', async (tempDir) => {
      const cachePath = path.join(tempDir, 'update-cache.json');
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ version: '0.9.0' }),
      });

      const output = await runCliCommand(
        () =>
          createCli({
            updateCheckOptions: {
              cachePath,
              fetchFn: fetchMock as unknown as typeof fetch,
              forceCheck: true,
            },
          }),
        'teiu',
        ['--version'],
      );

      expect(output).toContain(VERSION);
      expect(output).toContain('Nova versão disponível');
      expect(output).toContain('v0.9.0');
    });
  });

  it.each([
    ['invalid --db in compose', ['compose', '--db', 'oracle', '--yes', '--json'], 'INVALID_ARGUMENT'],
    ['invalid --cache in compose', ['compose', '--cache', 'memcached', '--yes', '--json'], 'INVALID_ARGUMENT'],
    ['invalid --provider in ci', ['ci', '--provider', 'bitbucket', '--json'], 'INVALID_ARGUMENT'],
    ['invalid --registry in ci', ['ci', '--registry', 'quay', '--json'], 'INVALID_ARGUMENT'],
    ['invalid --provider in init', ['init', '--provider', 'jenkins', '--yes', '--json'], 'INVALID_ARGUMENT'],
  ])('should reject %s with friendly JSON error and no stack trace', async (_, args, expectedCode) => {
    const { stdout, stderr, exitCode } = await runCliCapture(createCli, 'teiu', args);

    expect(exitCode).toBe(1);
    expect(stderr).toBe('');
    const parsed = JSON.parse(stdout);
    expect(parsed.status).toBe('error');
    expect(parsed.code).toBe(expectedCode);
    expect(parsed.hint).toBeDefined();
  });

  it.each(['habitat', 'docker', 'compose', 'ci', 'init', 'audit'])(
    'should return friendly error without stack trace for non-existent directory in %s',
    async (subcommand) => {
      const fakePath = path.join(fixturesDir, 'diretorio-que-nao-existe-999');
      const { stdout, stderr, exitCode } = await runCliCapture(createCli, 'teiu', [
        subcommand,
        fakePath,
      ]);

      expect(exitCode).toBe(1);
      expect(stderr).toContain('Diretório não encontrado');
      expect(stderr).not.toContain('Error:');
      expect(stderr).not.toContain('at ');
      expect(stdout).not.toContain('at ');
    },
  );
});
