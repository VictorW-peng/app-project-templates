import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const viteConfig = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');

describe('module dev proxy declarations', () => {
  it('keeps AGENT_PROXY_TARGET rules ordered before the generic /api proxy', () => {
    const agentRule = viteConfig.indexOf('`${paths.apiBaseUrl}/agent/`');
    const apiRule = viteConfig.indexOf("proxy[`^${paths.apiBaseUrl}");
    assert.notEqual(agentRule, -1);
    assert.notEqual(apiRule, -1);
    assert.ok(agentRule < apiRule, 'agent proxy rule must be declared before the generic api rule');
  });

  it('only enables the agent proxy when AGENT_PROXY_TARGET is configured', () => {
    assert.match(viteConfig, /if \(agentProxyTarget\)/);
  });

  it('preserves Agent routing, streaming and separate production errors', () => {
    const nginx = readFileSync(join(process.cwd(), 'deploy/nginx/site.conf.template'), 'utf8');
    const render = readFileSync(join(process.cwd(), 'deploy/nginx/start.sh'), 'utf8');
    assert.match(nginx, /\$\{AGENT_LOCATION\}[\s\S]+location \^~ \$\{BASE\}api\//);
    assert.match(render, /api\/agent\/[\s\S]+proxy_buffering off;[\s\S]+AGENT_PROXY_TARGET\}\/api\//);
    assert.match(nginx, /try_files \/runtime-config\.json =404;/);
    assert.match(nginx, /proxy_pass \$\{API_PROXY_TARGET\}\/api\//);
    assert.match(nginx, /try_files \$uri =404;/);
  });
});
