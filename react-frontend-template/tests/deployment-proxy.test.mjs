import assert from 'node:assert/strict';
import { createServer as createHttpServer } from 'node:http';
import { test } from 'node:test';
import { createServer as createViteServer } from 'vite';

test('Frontend subpath proxy keeps API requests and configuration inside the application', async (t) => {
  const requests = [];
  const upstream = createHttpServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    requests.push(request.url);
    response.writeHead(request.url === '/api/denied' ? 403 : 200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ url: request.url, body }));
  });
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => {
    upstream.close(resolve);
    upstream.closeAllConnections();
  }));
  const previous = {
    PUBLIC_PATH: process.env.PUBLIC_PATH,
    API_PROXY_TARGET: process.env.API_PROXY_TARGET,
    AGENT_PROXY_TARGET: process.env.AGENT_PROXY_TARGET,
    AGENT_LIGHT_ENABLED: process.env.AGENT_LIGHT_ENABLED,
  };
  process.env.PUBLIC_PATH = '/aiapp/python/';
  process.env.API_PROXY_TARGET = `http://127.0.0.1:${upstream.address().port}`;
  process.env.AGENT_PROXY_TARGET = '';
  process.env.AGENT_LIGHT_ENABLED = 'false';
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const vite = await createViteServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => vite.close());
  await vite.listen();
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
  const api = `${origin}/aiapp/python/api`;
  assert.deepEqual(await (await fetch(`${api}/users?page=2`)).json(), { url: '/api/users?page=2', body: '' });
  assert.deepEqual(await (await fetch(`${api}/users`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"name":"sample"}',
  })).json(), { url: '/api/users', body: '{"name":"sample"}' });
  assert.equal((await fetch(`${api}/denied`)).status, 403);
  assert.equal((await (await fetch(`${api}/health/liveness`)).json()).url, '/health/liveness');
  assert.equal((await fetch(`${api}/actuator/prometheus`)).status, 404);
  const config = await fetch(`${origin}/aiapp/python/runtime-config.json`);
  assert.match(config.headers.get('content-type'), /application\/json/);
  assert.ok((await config.json()).app.id);
  await fetch(`${origin}/api/users`);
  assert.equal(requests.length, 4, 'unprefixed API and actuator paths must not reach this application backend');
});

test('Frontend light-mode subpath proxy shares one upstream for /api and /api/agent', async (t) => {
  const requests = [];
  const upstream = createHttpServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    requests.push(request.url);
    response.writeHead(request.url === '/api/denied' ? 403 : 200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ url: request.url, body }));
  });
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => {
    upstream.close(resolve);
    upstream.closeAllConnections();
  }));
  const target = `http://127.0.0.1:${upstream.address().port}`;
  const previous = {
    PUBLIC_PATH: process.env.PUBLIC_PATH,
    API_PROXY_TARGET: process.env.API_PROXY_TARGET,
    AGENT_PROXY_TARGET: process.env.AGENT_PROXY_TARGET,
    AGENT_LIGHT_ENABLED: process.env.AGENT_LIGHT_ENABLED,
  };
  process.env.PUBLIC_PATH = '/aiapp/light/';
  process.env.API_PROXY_TARGET = target;
  process.env.AGENT_PROXY_TARGET = target;
  process.env.AGENT_LIGHT_ENABLED = 'true';
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const vite = await createViteServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => vite.close());
  await vite.listen();
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
  const api = `${origin}/aiapp/light/api`;
  assert.deepEqual(await (await fetch(`${api}/users?page=2`)).json(), { url: '/api/users?page=2', body: '' });
  assert.deepEqual(await (await fetch(`${api}/health`)).json(), { url: '/api/health', body: '' });
  assert.deepEqual(await (await fetch(`${api}/agent/health`)).json(), { url: '/api/agent/health', body: '' });
  const events = await fetch(`${api}/agent/events?cursor=12`);
  assert.equal(events.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await events.json(), { url: '/api/agent/events?cursor=12', body: '' });
  assert.equal((await fetch(`${api}/agent/internal/secret`)).status, 404);
  assert.equal((await fetch(`${api}/actuator/prometheus`)).status, 404);
  await fetch(`${origin}/api/users`);
  await fetch(`${origin}/health`);
  assert.equal(requests.length, 4, 'private, root-health and unprefixed paths must not reach the shared upstream');
});
