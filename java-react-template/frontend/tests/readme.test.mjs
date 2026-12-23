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
      'bash ./start.sh local',
      'bash ./stop.sh',
      'npm run build',
      'npm test',
      'npm run test:e2e',
      '/app',
      '/app/system/users',
      '/app/system/dictionaries',
      '/app/monitor/operation-logs',
      '/integration/manifest.json',
    ]) {
      assert.match(readme, new RegExp(text.replaceAll('/', '\\/')));
    }

    // Prohibition prose may name the command; runnable examples must use the scripts.
    const commandExamples = [...readme.matchAll(/```(?:bash|sh|shell|powershell)?\r?\n([\s\S]*?)```/g)]
      .map((match) => match[1]).join('\n');
    assert.match(commandExamples, /bash \.\/start\.sh local/);
    assert.doesNotMatch(commandExamples, /npm run dev/);
  });

  it('documents the retained platform library and current non-goals', () => {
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
    assert.match(readme, /http:\/\/127\.0\.0\.1:8001\/app/);
  });
});
