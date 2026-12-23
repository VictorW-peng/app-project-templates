import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const readmePath = join(process.cwd(), 'docs/guide.md');

describe('frontend user guide', () => {
  it('documents install, development, verification, and routes', () => {
    assert.ok(existsSync(readmePath), 'expected docs/guide.md to exist');

    const readme = readFileSync(readmePath, 'utf8');

    for (const text of [
      'npm ci',
      'bash service.sh install',
      'bash service.sh start local',
      'bash service.sh stop',
      'bash service.sh check production',
      'bash service.sh verify',
      'bash service.sh build production',
      'PUBLIC_PATH',
      'runtime-config.json',
      'deploy/nginx/site.conf.template',
      'npm run build',
      'npm test',
      'npm run test:e2e',
      '/app',
      '/embed',
      '/app/integrations',
      '/integration/manifest.json',
    ]) {
      assert.match(readme, new RegExp(text.replaceAll('/', '\\/')));
    }

    assert.doesNotMatch(readme, /npm run dev/);
  });

  it('documents third-party embedding and v1 non-goals', () => {
    const readme = readFileSync(readmePath, 'utf8');

    assert.match(readme, /第三方/);
    assert.match(readme, /iframe/i);
    assert.match(readme, /postMessage/);
    assert.match(readme, /非目标/);
    assert.match(readme, /SSR/);
    assert.match(readme, /micro-frontends/i);
  });

  it('documents VS Code startup steps in Chinese', () => {
    const readme = readFileSync(readmePath, 'utf8');

    assert.match(readme, /在 VS Code 中启动/);
    assert.match(readme, /code \./);
    assert.match(readme, /http:\/\/127\.0\.0\.1:15010\/app/);
  });
});
