import { it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

it('checks the project registry despite inherited overrides without changing dependencies', () => {
  const directory = mkdtempSync(join(tmpdir(), 'frontend-registry-'));
  try {
    copyFileSync(join(process.cwd(), 'install.sh'), join(directory, 'install.sh'));
    writeFileSync(join(directory, 'package.json'), '{"name":"registry-check","version":"1.0.0"}');
    writeFileSync(join(directory, 'package-lock.json'), '{}');
    writeFileSync(join(directory, '.npmrc'), 'registry=https://project-registry.invalid/npm/\n');
    mkdirSync(join(directory, 'node_modules'));
    const sentinel = join(directory, 'node_modules', 'keep.txt');
    writeFileSync(sentinel, 'existing dependencies');
    const bash = process.platform === 'win32'
      ? join(process.env.ProgramFiles || 'C:/Program Files', 'Git', 'bin', 'bash.exe')
      : 'bash';
    const result = spawnSync(bash, ['./install.sh', '--check-registry'], {
      cwd: directory,
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        ...process.env,
        NPM_CONFIG_REGISTRY: 'https://inherited-upper.invalid/',
        npm_config_registry: 'https://inherited-lower.invalid/',
        COREPACK_NPM_REGISTRY: 'https://inherited-corepack.invalid/',
      },
    });
    assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout);
    assert.match(result.stdout, /Using npm registry: https:\/\/project-registry\.invalid\/npm\//);
    assert.match(result.stdout, /Using Corepack npm registry: https:\/\/project-registry\.invalid\/npm\//);
    assert.equal(readFileSync(sentinel, 'utf8'), 'existing dependencies');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
