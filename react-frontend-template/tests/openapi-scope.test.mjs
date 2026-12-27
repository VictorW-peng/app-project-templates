import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

test('derived Python exports only the application scope without bootstrapping an environment', () => {
  const source = readFileSync('scripts/sync-openapi.mjs', 'utf8');
  assert.match(source, /'--scope',\s*'application'/);
  assert.doesNotMatch(source, /['"]uv['"]/);
  assert.match(source, /\.venv-windows/);
});
