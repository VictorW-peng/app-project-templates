import assert from 'node:assert/strict';
import { createServer as createHttpServer } from 'node:http';
import { test } from 'node:test';
import { createServer as createViteServer } from 'vite';

test('subpath development proxy preserves API paths, bodies, downloads and errors', async (t) => {
  const requests = [];
  const upstream = createHttpServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    requests.push({ method: request.method, url: request.url, body, contentType: request.headers['content-type'] });
    if (request.url === '/api/export') {
      response.setHeader('Content-Type', 'application/octet-stream');
      response.end('file-content');
    } else {
      response.writeHead(request.url === '/api/denied' ? 403 : 200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ url: request.url, body }));
    }
  });
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    upstream.close((error) => error ? reject(error) : resolve());
    upstream.closeAllConnections();
  }));

  const previous = { PUBLIC_PATH: process.env.PUBLIC_PATH, API_PROXY_TARGET: process.env.API_PROXY_TARGET };
  process.env.PUBLIC_PATH = '/aiapp/orders/';
  process.env.API_PROXY_TARGET = `http://127.0.0.1:${upstream.address().port}`;
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const vite = await createViteServer({
    server: { host: '127.0.0.1', port: 0 },
    logLevel: 'error',
  });
  t.after(() => vite.close());
  await vite.listen();
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
  const api = `${origin}/aiapp/orders/api`;
  assert.deepEqual(await (await fetch(`${api}/users?page=2`)).json(), { url: '/api/users?page=2', body: '' });
  const form = new FormData();
  form.append('file', new Blob(['sample-upload']), 'users.xlsx');
  assert.equal((await fetch(`${api}/import`, { method: 'POST', body: form })).status, 200);
  assert.equal(requests[1].url, '/api/import');
  assert.equal(requests[1].method, 'POST');
  assert.match(requests[1].contentType, /^multipart\/form-data; boundary=/);
  assert.match(requests[1].body, /sample-upload/);
  const download = await fetch(`${api}/export`, { method: 'POST' });
  assert.equal(download.headers.get('content-type'), 'application/octet-stream');
  assert.equal(await download.text(), 'file-content');
  const denied = await fetch(`${api}/denied`);
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('content-type'), 'application/json');
  await fetch(`${origin}/api/users`);
  assert.equal(requests.length, 4, 'root API must not reach the subpath application upstream');
});
