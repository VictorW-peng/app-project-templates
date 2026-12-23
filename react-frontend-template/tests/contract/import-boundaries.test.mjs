import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const platformRoots = ['src/platform', 'src/shared', 'src/app'];

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx|mjs)$/.test(entry)) acc.push(full);
  }
  return acc;
}

describe('platform layer import boundaries', () => {
  it('never imports from src/modules (including dynamic imports)', () => {
    const offenders = platformRoots.flatMap((root) => walk(join(process.cwd(), root)))
      .filter((file) => !file.includes('ModuleIdentityBridge'))
      .filter((file) => {
        const source = readFileSync(file, 'utf8');
        return /from\s+['"].*\/modules\//.test(source) || /import\(\s*['"].*\/modules\//.test(source);
      });
    assert.deepEqual(offenders, [], `platform files must not import modules: ${offenders.join(', ')}`);
  });
});