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
      'src/shared/config/app-config.ts',
      'public/integration/manifest.json',
    ]) {
      assert.ok(existsSync(join(root, path)), `expected ${path} to exist`);
    }
  });

  it('uses the project npm/Corepack registry with a shared workspace npm cache', () => {
    const installScript = readFileSync(join(root, 'install.sh'), 'utf8');
    const npmrc = readFileSync(join(root, '.npmrc'), 'utf8');

    assert.match(installScript, /NPM_CACHE_DIR/);
    assert.match(installScript, /\.dependency-cache\/npm/);
    assert.match(installScript, /--prefer-offline/);
    assert.match(installScript, /COREPACK_NPM_REGISTRY="\$\{PROJECT_NPM_REGISTRY\}"/);
    assert.match(npmrc, /^registry=https?:\/\/\S+\s*$/m);
  });

  it('provides a standalone frontend build entry', () => {
    assert.equal(existsSync(join(root, 'publish.sh')), false);
    assert.ok(existsSync(join(root, 'build.sh')));
    assert.ok(existsSync(join(root, 'build.env')));
    const buildScript = readFileSync(join(root, 'build.sh'), 'utf8');
    assert.doesNotMatch(buildScript, /release\.sh|scripts\/release/);
  });
});
