import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import test from 'node:test';

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

const sourceFiles = walk('src');

test('React views do not bypass the stylesheet and token system with inline styles', () => {
  const offenders = sourceFiles
    .filter((path) => ['.tsx', '.jsx'].includes(extname(path)))
    .filter((path) => /\bstyle\s*=\s*\{\s*\{/.test(readFileSync(path, 'utf8')));

  assert.deepEqual(offenders, []);
});

test('component styles consume tokens instead of embedding private color palettes', () => {
  const colorLiteral = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/i;
  const offenders = sourceFiles
    .filter((path) => extname(path) === '.css' && !path.endsWith('.tokens.css'))
    .filter((path) => path !== join('src', 'styles', 'tokens.css'))
    .filter((path) => colorLiteral.test(readFileSync(path, 'utf8')));

  assert.deepEqual(offenders, []);
});

test('styles do not use important declarations to hide cascade problems', () => {
  const offenders = sourceFiles
    .filter((path) => extname(path) === '.css')
    .filter((path) => /!important\b/.test(readFileSync(path, 'utf8')));

  assert.deepEqual(offenders, []);
});

test('the active theme uses the generic app token namespace', () => {
  const activeThemeFiles = [
    'src/styles/tokens.css',
    'src/styles/global.css',
    'src/shared/theme/theme-utils.ts',
  ];

  for (const path of activeThemeFiles) {
    assert.doesNotMatch(readFileSync(path, 'utf8'), /--xj-/);
  }
});

test('the application loads tokens before global component styles', () => {
  const entry = readFileSync('src/main.tsx', 'utf8');
  const tokensIndex = entry.indexOf("import './styles/tokens.css';");
  const globalIndex = entry.indexOf("import './styles/global.css';");

  assert.ok(tokensIndex >= 0, 'expected the token stylesheet to be imported');
  assert.ok(globalIndex > tokensIndex, 'expected tokens to load before global styles');
});

test('package.json does not declare @ant-design/icons or conflicting UI and CSS frameworks', () => {
  const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
  const declaredPackages = new Set([
    ...Object.keys(packageJson.dependencies ?? {}),
    ...Object.keys(packageJson.devDependencies ?? {}),
  ]);
  const forbiddenPackages = [
    '@ant-design/icons',
    'tailwindcss',
    '@tailwindcss/vite',
    '@mui/material',
    '@chakra-ui/react',
    'styled-components',
    '@emotion/react',
    '@emotion/styled',
    '@openuidev/react-ui',
  ];
  const offenders = forbiddenPackages.filter((pkg) => declaredPackages.has(pkg));

  assert.deepEqual(offenders, []);
});

test('src/shared/ui and src/shared/blocks export the complete 6+6 whitebox contract symbols', () => {
  const contracts = [
    {
      entryPath: 'src/shared/ui/index.ts',
      symbols: [
        'Button',
        'Input',
        'SearchInput',
        'Badge',
        'Card',
        'StatCard',
        'Segmented',
        'StateView',
      ],
    },
    {
      entryPath: 'src/shared/blocks/index.ts',
      symbols: [
        'PageHeader',
        'FilterBar',
        'SplitWorkspace',
        'ComposerBox',
        'StepTrace',
        'InlineConfirmCard',
        'ArtifactPanel',
      ],
    },
  ];

  for (const { entryPath, symbols } of contracts) {
    assert.equal(existsSync(entryPath), true, `missing whitebox barrel: ${entryPath}`);
    const source = readFileSync(entryPath, 'utf8');
    for (const symbol of symbols) {
      const pattern = new RegExp(
        `export\\s*(?:\\{[^}]*(?<!\\btype\\s+)\\b${symbol}\\b|(?:const|function|class)\\s+${symbol}\\b)`,
      );
      assert.match(source, pattern, `${entryPath} must export ${symbol}`);
    }
  }
});

test('retired duplicate shared component wrappers and stylesheets are removed', () => {
  const retiredPaths = [
    'src/shared/components/empty-state/EmptyState.tsx',
    'src/shared/components/loading-state/LoadingState.tsx',
    'src/shared/components/page-header/PageHeader.tsx',
    'src/shared/components/page-header/page-header.css',
    'src/shared/components/error-state/error-state.css',
  ];

  for (const retiredPath of retiredPaths) {
    assert.equal(
      existsSync(retiredPath),
      false,
      `expected retired file to be removed: ${retiredPath}`,
    );
  }
});
