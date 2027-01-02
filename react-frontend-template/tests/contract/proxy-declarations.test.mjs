import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const viteConfig = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');

describe('module dev proxy declarations', () => {
  for (const base of ['/', '/tools/']) {
    it(`checks both proxy destinations at ${base} without opening an upstream connection`, async () => {
      const { loadConfigFromFile } = await import('vite');
      const original = { ...process.env };
      try {
        process.env.PUBLIC_PATH = base;
        process.env.API_PROXY_TARGET = 'http://127.0.0.1:1';
        process.env.AGENT_PROXY_TARGET = 'http://127.0.0.1:2';
        process.env.AGENT_LIGHT_ENABLED = 'false';
        const { config } = await loadConfigFromFile({ command: 'serve', mode: 'local' });
        assert.equal(Object.hasOwn(config.server.proxy, '/health'), true);
        assert.equal(Object.hasOwn(config.server.proxy, '/metrics'), true);
        const plugin = config.plugins.find((item) => item.name === 'public-api-boundary');
        let check;
        plugin.configureServer({
          middlewares: {
            use(handler) {
              check = handler;
            },
          },
        });
        const headers = {
          cookie: 'test',
          authorization: 'test',
          origin: 'http://localhost',
          'x-chat-viewer': 'sample',
          'last-event-id': 'sample',
          'x-app-client': 'browser',
          'x-request-id': 'sample',
        };
        for (const path of ['api/business/example', 'api/agent/events?cursor=12']) {
          const url = base + path;
          const request = { url, headers: { ...headers, 'x-agent-service-token': 'discard' } };
          let forwarded = false;
          const response = {};
          check(
            request,
            {
              setHeader(name, value) {
                response[name] = value;
              },
            },
            () => {
              forwarded = true;
            },
          );
          assert.equal(forwarded, true);
          assert.deepEqual(request.headers, headers);
          const key = Object.keys(config.server.proxy).find((prefix) =>
            prefix.startsWith('^') ? new RegExp(prefix).test(url) : url.startsWith(prefix),
          );
          const rule = config.server.proxy[key];
          const chat = path.includes('/agent/');
          assert.equal(
            rule.target,
            chat ? process.env.AGENT_PROXY_TARGET : process.env.API_PROXY_TARGET,
          );
          assert.equal(rule.rewrite(url), chat ? '/api/events?cursor=12' : '/api/business/example');
          if (chat) assert.equal(response['Cache-Control'], 'no-store');
        }
        for (const path of [
          'api/internal/agent',
          'api/agent/internal/agent',
          'api/agent/mcp',
          'api/actuator',
          'api/actuator/prometheus',
          'api/actuator/metrics',
          'api/actuator/info',
          'mcp',
        ]) {
          const response = { end() {} };
          check({ url: base + path, headers: {} }, response, () =>
            assert.fail('private path forwarded'),
          );
          assert.equal(response.statusCode, 404);
        }
      } finally {
        for (const name of [
          'PUBLIC_PATH',
          'API_PROXY_TARGET',
          'AGENT_PROXY_TARGET',
          'AGENT_LIGHT_ENABLED',
        ]) {
          if (original[name] === undefined) delete process.env[name];
          else process.env[name] = original[name];
        }
      }
    });

    it(`supports shared-upstream light mode at ${base} without opening an upstream connection`, async () => {
      const { loadConfigFromFile } = await import('vite');
      const original = { ...process.env };
      try {
        process.env.PUBLIC_PATH = base;
        process.env.AGENT_LIGHT_ENABLED = 'true';
        process.env.API_PROXY_TARGET = 'http://127.0.0.1:1';
        delete process.env.AGENT_PROXY_TARGET;
        await assert.rejects(
          loadConfigFromFile({ command: 'serve', mode: 'local' }, undefined, undefined, 'silent'),
          /Light application requires one upstream/,
        );

        process.env.AGENT_PROXY_TARGET = 'http://127.0.0.1:2';
        await assert.rejects(
          loadConfigFromFile({ command: 'serve', mode: 'local' }, undefined, undefined, 'silent'),
          /Light application requires one upstream/,
        );

        process.env.AGENT_LIGHT_ENABLED = 'yes';
        process.env.AGENT_PROXY_TARGET = 'http://127.0.0.1:1';
        await assert.rejects(
          loadConfigFromFile({ command: 'serve', mode: 'local' }, undefined, undefined, 'silent'),
          /Invalid AGENT_LIGHT_ENABLED/,
        );

        process.env.AGENT_LIGHT_ENABLED = 'true';
        process.env.AGENT_PROXY_TARGET = 'http://127.0.0.1:1';
        const { config } = await loadConfigFromFile({ command: 'serve', mode: 'local' });
        assert.equal(Object.hasOwn(config.server.proxy, '/health'), false);
        assert.equal(Object.hasOwn(config.server.proxy, '/metrics'), false);
        const plugin = config.plugins.find((item) => item.name === 'public-api-boundary');
        let check;
        plugin.configureServer({
          middlewares: {
            use(handler) {
              check = handler;
            },
          },
        });
        const headers = {
          cookie: 'test',
          authorization: 'test',
          origin: 'http://localhost',
          'x-chat-viewer': 'sample',
          'last-event-id': 'sample',
          'x-app-client': 'browser',
          'x-request-id': 'sample',
        };
        for (const [path, expected] of [
          ['api/business/example', '/api/business/example'],
          ['api/health', '/api/health'],
          ['api/health/liveness', '/api/health/liveness'],
          ['api/agent/events?cursor=12', '/api/agent/events?cursor=12'],
        ]) {
          const url = base + path;
          const request = { url, headers: { ...headers, 'x-agent-service-token': 'discard' } };
          let forwarded = false;
          const response = {};
          check(
            request,
            {
              setHeader(name, value) {
                response[name] = value;
              },
            },
            () => {
              forwarded = true;
            },
          );
          assert.equal(forwarded, true);
          assert.deepEqual(request.headers, headers);
          const key = Object.keys(config.server.proxy).find((prefix) =>
            prefix.startsWith('^') ? new RegExp(prefix).test(url) : url.startsWith(prefix),
          );
          const rule = config.server.proxy[key];
          assert.equal(rule.target, process.env.API_PROXY_TARGET);
          assert.equal(rule.rewrite(url), expected);
          if (path.includes('/agent/')) assert.equal(response['Cache-Control'], 'no-store');
        }
        for (const path of [
          'api/internal/agent',
          'api/agent/internal/agent',
          'api/agent/mcp',
          'api/actuator',
          'api/actuator/prometheus',
          'mcp',
        ]) {
          const response = { end() {} };
          check({ url: base + path, headers: {} }, response, () =>
            assert.fail('private path forwarded'),
          );
          assert.equal(response.statusCode, 404);
        }
      } finally {
        for (const name of [
          'PUBLIC_PATH',
          'API_PROXY_TARGET',
          'AGENT_PROXY_TARGET',
          'AGENT_LIGHT_ENABLED',
        ]) {
          if (original[name] === undefined) delete process.env[name];
          else process.env[name] = original[name];
        }
      }
    });
  }

  it('applies business requirements only at runtime and resolves the selected public path', async (t) => {
    const { loadConfigFromFile } = await import('vite');
    const { default: fs } = await import('node:fs');
    const original = fs.readFileSync;
    const declaration = JSON.parse(original('startup.json', 'utf8'));
    declaration.business_inputs.push({
      ...declaration.inputs[0], key: 'BIZ_THEME', defaults: {}, required: 'blocking',
      when: { environment: ['local'] }, empty_allowed: false,
    });
    t.mock.method(fs, 'readFileSync', (file, ...args) =>
      file === join(process.cwd(), 'startup.json') ? JSON.stringify(declaration) : original(file, ...args),
    );
    const load = (command) => loadConfigFromFile({ command, mode: 'local' }, undefined, undefined, 'silent');
    const originalEnv = process.env;
    try {
      process.env = { ...originalEnv, APP_ENV: 'local' };
      delete process.env.BIZ_THEME;
      delete process.env.PUBLIC_PATH;
      delete process.env.APP_ENV_FILE;
      await assert.rejects(load('serve'), /BIZ_THEME/);
      await load('build');
      process.env.BIZ_THEME = 'blue';
      declaration.inputs.find((item) => item.key === 'PUBLIC_PATH').defaults.local = '/tools/';
      const { config } = await load('serve');
      assert.equal(config.base, '/tools/');
    } finally {
      process.env = originalEnv;
    }
  });

  it('rejects private files nested in public assets before serving or building', async (t) => {
    const { loadConfigFromFile } = await import('vite');
    const { default: fs } = await import('node:fs');
    const read = fs.readdirSync;
    const folder = join(process.cwd(), 'public', 'integration');
    const marker = read(process.cwd(), { withFileTypes: true }).find((file) => file.name === '.env.example');
    assert.ok(marker);
    t.mock.method(fs, 'readdirSync', (dir, options) => {
      const files = read(dir, options);
      if (dir === folder && options?.withFileTypes) files.push(marker);
      return files;
    });
    for (const command of ['serve', 'build']) {
      await assert.rejects(loadConfigFromFile({ command, mode: 'production' }, undefined, undefined, 'silent'),
        /Private or linked public asset/);
    }
  });

  it('forwards only bounded first hops, strips the source and never logs a failed query', async (t) => {
    const { runnerImport } = await import('vite');
    const {
      module: { forwardEntry },
    } = await runnerImport('./vite.config.ts');
    const { createServer } = await import('node:http');
    const { once } = await import('node:events');
    const seen = [];
    const upstream = createServer({ maxHeaderSize: 32768 }, (req, res) => {
      seen.push({
        length: new URL(req.url, 'http://localhost').searchParams.get('xj_token').length,
        referer: req.headers.referer,
        cookie: !!req.headers.cookie,
      });
      res.writeHead(303, { Location: '/tools/login#xj-pending' });
      res.end();
    });
    const bind = async (server) => {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      return 'http://127.0.0.1:' + server.address().port;
    };
    const target = await bind(upstream);
    const logged = [];
    const front = createServer({ maxHeaderSize: 32768 }, (req, res) => {
      const base = req.url.startsWith('/tools/') ? '/tools/' : '/';
      req.originalUrl = req.url;
      forwardEntry(req, res, base, target, true);
      assert.equal(req.originalUrl, req.url);
      logged.push(req.url);
    });
    const site = await bind(front);
    t.after(() => {
      front.close();
      upstream.close();
    });
    const send = async (base, length) => {
      const reply = await fetch(site + base + 'api/xinjing/entry?xj_token=' + 'a'.repeat(length), {
        redirect: 'manual',
        headers: { Referer: 'https://invalid.example/', Cookie: 'mock=' + 'b'.repeat(8200) },
      });
      assert.equal(reply.status, 303);
      assert.equal(reply.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(reply.headers.get('cache-control'), 'no-store');
      return reply.headers.get('location');
    };
    assert.equal(await send('/tools/', 8192), '/tools/login#xj-pending');
    assert.equal(await send('/', 8193), '/login#xj-error');
    for (const method of ['POST', 'HEAD']) {
      const reply = await fetch(site + '/api/xinjing/entry?xj_token=sample', {
        method,
        redirect: 'manual',
      });
      assert.equal(reply.status, 404, `non-GET ${method} must return 404`);
    }
    assert.deepEqual(seen, [{ length: 8192, referer: undefined, cookie: true }]);
    await new Promise((resolve) => upstream.close(resolve));
    assert.equal(await send('/', 8192), '/login#xj-error');
    assert.deepEqual(logged, [
      '/tools/api/xinjing/entry',
      '/api/xinjing/entry',
      '/api/xinjing/entry',
      '/api/xinjing/entry',
      '/api/xinjing/entry',
    ]);
  });

  it('keeps first-hop errors out of the generic proxy logger and permits a full request line', () => {
    const nginx = readFileSync('deploy/nginx/site.conf.template', 'utf8');
    const renderer = readFileSync('deploy/nginx/start.sh', 'utf8');
    assert.match(renderer, /XJ_GATE='return 404;'/);
    assert.match(renderer, /loginMode == "xinjing"[\s\S]+502 503 504 = @xj_failed/);
    assert.match(nginx, /large_client_header_buffers 4 32k;/);
    assert.match(nginx, /location = \$\{BASE\}api\/xinjing\/entry/);
    assert.match(
      nginx,
      /if \(\$request_method != GET\) \{[\s\S]*error_page 404 =404 @xj_not_found;[\s\S]*return 404;/,
    );
    assert.match(nginx, /location @xj_not_found \{[\s\S]*return 404;[\s\S]*\}/);
    assert.match(nginx, /error_log \/dev\/null/);
    assert.match(nginx, /Referrer-Policy "?no-referrer/);
    assert.match(nginx, /login#xj-error/);
    assert.match(viteConfig, /maxHeaderSize/);
  });

  it('blocks private endpoints before either upstream and strips the bridge header', () => {
    const nginx = readFileSync(join(process.cwd(), 'deploy/nginx/site.conf.template'), 'utf8');
    const render = readFileSync(join(process.cwd(), 'deploy/nginx/start.sh'), 'utf8');
    assert.match(nginx, /proxy_set_header X-Agent-Service-Token "";/i);
    assert.match(nginx, /internal\|mcp/);
    assert.match(nginx, /if \(\$uri ~\* "\^\$\{BASE\}api\/actuator\(\/\|\$\)"\) \{ return 404; \}/);
    assert.match(render, /api\/agent\/.*return 404;/);
    assert.match(viteConfig, /delete request.headers\['x-agent-service-token'\]/);
    assert.match(viteConfig, /allowProxyPath/);
  });
  it('keeps AGENT_PROXY_TARGET rules ordered before the generic /api proxy', () => {
    const agentRule = viteConfig.indexOf('`${paths.apiBaseUrl}/agent/`');
    const apiRule = viteConfig.indexOf('proxy[`^${paths.apiBaseUrl}');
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
    assert.match(
      nginx,
      /\$\{AGENT_LOCATION\}[\s\S]+\$\{HEALTH_LOCATION\}[\s\S]+location \^~ \$\{BASE\}api\//,
    );
    assert.doesNotMatch(nginx, /location = \$\{BASE\}api\/health/);
    assert.match(render, /AGENT_LIGHT_ENABLED.*IN\("true", "false"\)/);
    assert.match(render, /Light application requires one upstream\./);
    assert.match(render, /AGENT_UPSTREAM_PATH="\/api\/"/);
    assert.match(render, /AGENT_UPSTREAM_PATH="\/api\/agent\/"/);
    assert.match(
      render,
      /api\/agent\/[\s\S]+proxy_buffering off;[\s\S]+proxy_pass \$\{AGENT_PROXY_TARGET\}\$\{AGENT_UPSTREAM_PATH\};/,
    );
    assert.match(
      render,
      /HEALTH_LOCATION="location = \$\{BASE\}api\/health \{ proxy_pass \$\{API_PROXY_TARGET\}\/health; \}/,
    );
    assert.match(render, /envsubst '[^']*\$\{HEALTH_LOCATION\}[^']*'/);
    assert.match(nginx, /try_files \/runtime-config\.json =404;/);
    assert.match(nginx, /proxy_pass \$\{API_PROXY_TARGET\}\/api\//);
    assert.match(nginx, /try_files \$uri =404;/);
  });
});
