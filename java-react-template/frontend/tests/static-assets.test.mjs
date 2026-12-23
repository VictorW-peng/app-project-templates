import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

describe('runtime static assets', () => {
  it('does not ship an external frontend config', () => {
    assert.equal(existsSync(join(root, 'public/runtime-config.json')), false);
  });

  it('provides a platform manifest at the integration path', () => {
    const manifestPath = 'public/integration/manifest.json';
    assert.ok(existsSync(join(root, manifestPath)), `expected ${manifestPath} to exist`);

    const manifest = readJson(manifestPath);

    assert.equal(manifest.schemaVersion, '1.0.0');
    assert.ok(manifest.appId);
    assert.ok(manifest.name);
    assert.ok(manifest.version);
    assert.equal(manifest.entry?.standaloneUrl, '/app');
    assert.equal(manifest.entry?.embedUrl, '/embed');
    assert.equal(manifest.entry?.manifestUrl, '/integration/manifest.json');
    assert.ok(manifest.capabilities?.supportsPostMessage);
    assert.ok(manifest.preferredSize?.minWidth);
    assert.ok(manifest.preferredSize?.minHeight);
  });
});
