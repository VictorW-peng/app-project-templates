import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import test from 'node:test';

const sourceRoot = join(process.cwd(), 'src', 'modules');

function collectSourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectSourceFiles(path);
    return ['.ts', '.tsx'].includes(extname(entry.name)) ? [path] : [];
  });
}

const sourceFiles = collectSourceFiles(sourceRoot);

function assertSourceDoesNotMatch(pattern, explanation) {
  for (const path of sourceFiles) {
    const source = readFileSync(path, 'utf8');
    assert.doesNotMatch(source, pattern, `${relative(process.cwd(), path)}: ${explanation}`);
  }
}

test('business modules use the runtime API client instead of direct network clients', () => {
  assertSourceDoesNotMatch(/\bfetch\s*\(/, 'use runtime.apiClient instead of fetch');
  assertSourceDoesNotMatch(/\baxios\b/, 'do not introduce a second HTTP client');
});

test('business modules do not persist authentication or depend on browser storage', () => {
  assertSourceDoesNotMatch(
    /\b(?:localStorage|sessionStorage|document\.cookie)\b/,
    'authentication and key business state must not use browser persistence',
  );
});

test('business modules do not use browser-native confirmation dialogs', () => {
  assertSourceDoesNotMatch(
    /\b(?:window\.)?(?:confirm|prompt)\s*\(/,
    'use controlled Ant Design confirmation UI',
  );
});

test('generated business modules cannot be delivered with unfinished scaffold markers', () => {
  assertSourceDoesNotMatch(
    /SCAFFOLD_TODO/,
    'finish the generated contract, add behavior tests, and remove the scaffold marker',
  );
});

test('business modules do not import @ant-design/icons directly', () => {
  assertSourceDoesNotMatch(/@ant-design\/icons/, 'use lucide-react instead of @ant-design/icons');
});

test('business modules do not reference retired shared/components wrappers', () => {
  assertSourceDoesNotMatch(
    /shared\/components\/(?:page-header|empty-state|loading-state)\b/,
    'use src/shared/ui and src/shared/blocks instead of retired shared/components wrappers',
  );
});
