import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';

const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
const readme = readFileSync('docs/guide.md', 'utf8');
const agents = readFileSync('AGENTS.md', 'utf8');
const standardsRoot = existsSync('docs/standards/README.md') ? 'docs/standards' : (existsSync('../standards/README.md') ? '../standards' : '../../standards');

test('check script covers lint tests build and e2e', () => {
  assert.equal(
    packageJson.scripts.check,
    'npm run api:check && npm run typecheck && npm run lint && npm run lint:styles && npm test && npm run build && npm run test:e2e',
  );
});

test('OpenAPI contract and module generator are enforced by package scripts', () => {
  assert.equal(packageJson.scripts['api:sync'], 'node ./scripts/sync-openapi.mjs');
  assert.equal(packageJson.scripts['api:check'], 'node ./scripts/sync-openapi.mjs --check');
  assert.equal(packageJson.scripts['generate:module'], 'node ./scripts/generate-module.mjs');
  assert.equal(existsSync('openapi/openapi.json'), true);
  assert.equal(existsSync('src/generated/api/types.gen.ts'), true);
  assert.equal(existsSync('scripts/module-contract.example.json'), true);
});

test('performance accessibility and visual regression gates are present', () => {
  assert.match(packageJson.scripts.build, /build:budget/);
  assert.equal(existsSync('scripts/check-bundle-budget.mjs'), true);
  assert.equal(existsSync('tests/e2e/visual-accessibility.spec.ts'), true);
  // 视觉截图基线需人工确认后重建；构建预算与 axe/键盘用例保留在 visual-accessibility.spec.ts。
});

test('production runtime cannot grant local default permissions', () => {
  const production = JSON.parse(
    readFileSync('runtime-config/runtime-config.production.json', 'utf8'),
  );
  assert.deepEqual(production.permissions.localDefaults, []);
});

test('Ant Design CLI is pinned for offline agent guidance', () => {
  assert.equal(packageJson.devDependencies['@ant-design/cli'], '6.5.4');
  assert.match(packageJson.scripts['antd:query'], /--version 6\.3\.6/);
  assert.match(packageJson.scripts['antd:lint'], /--version 6\.3\.6/);
  assert.match(packageJson.scripts['antd:usage'], /--version 6\.3\.6/);
});

test('reference examples are documented and restricted to local development', () => {
  assert.equal(existsSync('src/modules/reference-examples/README.md'), true);
  const registryEntry = readFileSync('src/modules/reference-examples/manifest.ts', 'utf8');
  assert.match(registryEntry, /devOnly: true/);
  const appModules = readFileSync('src/app/modules/registry.ts', 'utf8');
  assert.match(appModules, /reference-examples\/manifest/);
});

test('AI business development standard is linked from governance and examples', () => {
  const standardPath = `${standardsRoot}/frontend/ai-feature-development-standard.md`;
  const referenceIndex = readFileSync('src/modules/reference-examples/README.md', 'utf8');

  assert.equal(existsSync(standardPath), true);
  assert.match(agents, /docs\/standards\/frontend\/ai-feature-development-standard\.md/);
  assert.match(referenceIndex, /docs\/standards\/frontend\/ai-feature-development-standard\.md/);
});

test('prettier ignores generated and temporary assets', () => {
  assert.equal(existsSync('.prettierignore'), true);
  const ignore = readFileSync('.prettierignore', 'utf8');

  for (const pattern of [
    'node_modules/',
    'dist/',
    'coverage/',
    'test-results/',
    'playwright-report/',
    '.codex-temp/',
  ]) {
    assert.match(ignore, new RegExp(pattern.replace('.', '\\.')));
  }
});

test('MSW API mock baseline is wired into Vitest setup', () => {
  assert.equal(existsSync('tests/setup/msw.ts'), true);
  assert.match(readFileSync('tests/setup/vitest.setup.ts', 'utf8'), /msw/);
});

test('user guide documents team business development guardrails', () => {
  for (const phrase of [
    'module-contract',
    '运行时访问',
    '嵌入调试',
    'BrowserRouter rewrite',
    'production origin allowlist',
  ]) {
    assert.match(readme, new RegExp(phrase, 'i'));
  }
});

test('frontend governance requires the generic AI UI engineering standard', () => {
  const standardPath = `${standardsRoot}/frontend/ai-ui-design-engineering-standard.md`;
  const briefPath = `${standardsRoot}/templates/frontend/ai-ui-design-brief.md`;

  assert.equal(existsSync(standardPath), true);
  assert.equal(existsSync(briefPath), true);
  assert.match(agents, /docs\/standards\/frontend\/ai-ui-design-engineering-standard\.md/);
  assert.match(readme, /docs\/standards\/frontend\/ai-ui-design-engineering-standard\.md/);

  const standard = readFileSync(standardPath, 'utf8');
  assert.match(standard, /AI UI 设计与样式工程标准/);
  assert.match(standard, /设计简报/);
  assert.match(standard, /视觉验收/);
});

test('default theme exposes brand-independent semantic tokens', () => {
  const tokens = readFileSync('src/styles/tokens.css', 'utf8');
  const globalStyles = readFileSync('src/styles/global.css', 'utf8');

  for (const token of [
    '--app-color-brand: #2563eb',
    '--app-radius-container: 8px',
    '--app-font-size-body: 14px',
    '--app-color-bg-page:',
    '--app-space-4: 16px',
  ]) {
    assert.match(tokens, new RegExp(token));
  }
  assert.doesNotMatch(tokens, /--xj-/);
  assert.match(globalStyles, /overflow: hidden/);
  assert.match(globalStyles, /\.shell-layout/);
});

test('style lint and source guardrails prevent improvised styling', () => {
  assert.equal(packageJson.scripts['lint:styles'], 'stylelint "src/**/*.css"');
  assert.equal(existsSync('stylelint.config.mjs'), true);
  assert.equal(existsSync('tests/style-guardrails.test.mjs'), true);
});

test('Xinjing visual profile remains available but optional', () => {
  const standardPath = `${standardsRoot}/ui/xinjing-integrated-ai-app-ui-standard-20260604.md`;
  assert.equal(existsSync(standardPath), true);
  assert.match(agents, /视觉档/);
});
