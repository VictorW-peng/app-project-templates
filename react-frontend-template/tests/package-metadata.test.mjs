import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8'));

describe('package metadata', () => {
  it('declares required runtime dependencies', () => {
    for (const dep of [
      'react',
      'react-dom',
      'react-router',
      'antd',
      'clsx',
      'lucide-react',
      '@tanstack/react-query',
      'zod',
      'dayjs',
    ]) {
      assert.ok(pkg.dependencies?.[dep], `expected dependency ${dep}`);
    }
  });

  it('declares required development dependencies', () => {
    for (const dep of [
      '@vitejs/plugin-react',
      'typescript',
      'vite',
      'eslint',
      'typescript-eslint',
      'prettier',
      'vitest',
      '@testing-library/react',
      '@testing-library/user-event',
      'msw',
      '@playwright/test',
      '@hey-api/openapi-ts',
      '@axe-core/playwright',
      'stylelint',
      'stylelint-config-standard',
    ]) {
      assert.ok(pkg.devDependencies?.[dep], `expected devDependency ${dep}`);
    }
  });

  it('declares scaffold scripts', () => {
    for (const script of [
      'dev',
      'build',
      'build:budget',
      'preview',
      'lint',
      'lint:styles',
      'test',
      'test:watch',
      'test:e2e',
      'test:e2e:update-snapshots',
      'antd:query',
      'antd:doctor',
      'antd:lint',
      'antd:usage',
      'api:sync',
      'api:check',
      'generate:module',
      'format',
      'check',
    ]) {
      assert.ok(pkg.scripts?.[script], `expected script ${script}`);
    }
  });

  it('is a private ES module package', () => {
    assert.equal(pkg.private, true);
    assert.equal(pkg.type, 'module');
  });
});
