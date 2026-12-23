import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const viteConfig = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');

describe('module dev proxy declarations', () => {
  it('keeps AGENT_PROXY_TARGET rules ordered before the generic /api proxy', () => {
    const agentRule = viteConfig.indexOf('`${paths.apiBaseUrl}/agent/`');
    const apiRule = viteConfig.indexOf("proxy[`^${paths.apiBaseUrl}");
    if (agentRule === -1) {
      assert.ok(apiRule !== -1, 'generic api proxy rule must exist');
      return;
    }
    assert.ok(agentRule < apiRule, 'agent proxy rule must be declared before the generic api rule');
  });

  it('only enables the agent proxy when AGENT_PROXY_TARGET is configured', () => {
    assert.match(viteConfig, /if \(agentProxyTarget\)/);
  });
});