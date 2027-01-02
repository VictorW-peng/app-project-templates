import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), 'utf8');

describe('tool configuration', () => {
  it('typechecks application files without including test sources in the build', () => {
    const files = execFileSync(process.execPath, [
      'node_modules/typescript/bin/tsc', '-p', 'tsconfig.build.json', '--listFilesOnly',
    ], { encoding: 'utf8' }).replaceAll('\\', '/').split('\n');
    const frontend = root.replaceAll('\\', '/');
    assert.ok(files.some((file) => file.trim() === `${frontend}/src/main.tsx`));
    assert.equal(files.some((file) => file.startsWith(`${frontend}/tests/`)), false);
    assert.equal(files.some((file) => /\/(?:vitest|playwright)\.config\.ts$/.test(file)), false);
  });

  it('configures Vite for React', () => {
    const viteConfig = read('vite.config.ts');

    assert.match(viteConfig, /@vitejs\/plugin-react/);
    assert.match(viteConfig, /react\(\)/);
    assert.match(
      viteConfig,
      /apiProxyTarget\s*=\s*lightMode\s*\?\s*values\.API_PROXY_TARGET\s*:\s*\(values\.API_PROXY_TARGET\s*\?\?\s*['"]http:\/\/127\.0\.0\.1:15011['"]\)/,
    );
    assert.match(viteConfig, /Light application requires one upstream\./);
    assert.match(viteConfig, /target:\s*apiProxyTarget/);
  });

  it('configures Vitest for jsdom and setup file', () => {
    const vitestConfig = read('vitest.config.ts');

    assert.match(vitestConfig, /environment:\s*['"]jsdom['"]/);
    assert.match(vitestConfig, /tests\/setup\/vitest\.setup\.ts/);
  });

  it('configures Playwright with e2e directory and dev server', () => {
    const playwrightConfig = read('playwright.config.ts');

    assert.match(playwrightConfig, /testDir:\s*['"]\.\/tests\/e2e['"]/);
    assert.match(playwrightConfig, /npm run dev/);
    assert.match(playwrightConfig, /PLAYWRIGHT_PORT\s*\?\?\s*['"]18081['"]/);
    assert.match(playwrightConfig, /host\s*=\s*['"]127\.0\.0\.1['"]/);
    assert.match(playwrightConfig, /baseURL\s*=\s*`http:\/\/\$\{host\}:\$\{port\}`/);
  });

  it('configures ESLint and Prettier baselines', () => {
    const eslintConfig = read('eslint.config.mjs');
    const prettierConfig = JSON.parse(read('.prettierrc.json'));

    assert.match(eslintConfig, /typescript-eslint/);
    assert.equal(prettierConfig.singleQuote, true);
    assert.equal(prettierConfig.trailingComma, 'all');
  });

  it('ignores generated dependency and report directories', () => {
    const gitignore = read('.gitignore');

    for (const path of ['node_modules/', 'dist/', 'coverage/', 'test-results/', 'playwright-report/']) {
      assert.match(gitignore, new RegExp(path.replace('/', '\\/')));
    }
  });

  it('has test support directories', () => {
    assert.ok(existsSync(join(root, 'tests/setup/vitest.setup.ts')));
    assert.ok(existsSync(join(root, 'tests/e2e')));
  });
});
