import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();

describe('project scaffold shape', () => {
  it('creates frontend project files at the repository root', () => {
    for (const path of [
      'package.json',
      'src',
      'public',
      'tests',
      'tsconfig.json',
      'vite.config.ts',
      'vitest.config.ts',
      'playwright.config.ts',
      'eslint.config.mjs',
      'clean.sh',
      '.prettierrc.json',
      '.gitignore',
    ]) {
      assert.ok(existsSync(join(root, path)), `expected ${path} to exist`);
    }
  });

  it('provides current contributor guidance and environment templates', () => {
    for (const path of [
      'AGENTS.md',
      'README.md',
      'runtime-config/runtime-config.local.json',
      'runtime-config/runtime-config.production.json',
      'public/integration/manifest.json',
    ]) {
      assert.ok(existsSync(join(root, path)), `expected ${path} to exist`);
    }
  });

  it('supports a shared workspace npm cache without hardcoding a registry', () => {
    const installScript = readFileSync(join(root, 'install.sh'), 'utf8');

    assert.match(installScript, /NPM_CACHE_DIR/);
    assert.match(installScript, /\.dependency-cache\/npm/);
    assert.match(installScript, /--prefer-offline/);
    assert.doesNotMatch(installScript, /registry\s*=/);
  });

  it('requires an explicit external publish root', () => {
    const publishScript = readFileSync(join(root, 'publish.sh'), 'utf8');

    assert.match(publishScript, /DEPLOY_ROOT="\$\{DEPLOY_ROOT:-\}"/);
    assert.match(publishScript, /DEPLOY_ROOT is not configured/);
    assert.doesNotMatch(publishScript, /DEFAULT_DEPLOY_ROOT/);
  });
});
