import fs from 'node:fs';
import path from 'node:path';
import { request as httpRequest, type IncomingMessage, type ServerResponse } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import {
  allowProxyPath,
  deploymentPaths,
  rewriteAgentPath,
  rewriteApiPath,
} from './src/shared/config/deployment-paths';
import { runtimeConfigSchema } from './src/shared/config/runtime-config-schema';

const frontendRoot = path.dirname(fileURLToPath(import.meta.url));
const supportedEnvironments = new Set(['local', 'test', 'production']);

// 在 Vite 代理和错误日志之前接管首跳。仅接受后端约定的站内 303，不转发上游正文。
export function forwardEntry(
  req: IncomingMessage,
  res: ServerResponse,
  base: string,
  target: string,
  enabled: boolean,
) {
  const original = req.url ?? '';
  const entry = base + 'api/xinjing/entry';
  if (original.split('?', 1)[0] !== entry) return false;
  req.url = entry;
  if ('originalUrl' in req) req.originalUrl = entry;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const fail = () => {
    if (res.headersSent || res.destroyed) return;
    res.writeHead(303, { Location: base + 'login#xj-error' });
    res.end();
  };
  if (!enabled || req.method !== 'GET') {
    res.writeHead(404);
    res.end();
    return true;
  }
  const query = original.slice(entry.length);
  const tickets = new URLSearchParams(query).getAll('xj_token');
  if (tickets.length !== 1 || !tickets[0] || tickets[0].length > 8192) {
    fail();
    return true;
  }
  const headers = { ...req.headers };
  for (const name of [
    'host',
    'connection',
    'referer',
    'x-agent-service-token',
    'content-length',
    'transfer-encoding',
  ])
    delete headers[name];
  try {
    const request = target.startsWith('https:') ? httpsRequest : httpRequest;
    const upstream = request(
      target,
      { path: '/api/xinjing/entry' + query, headers, timeout: 10000 },
      (response) => {
        const location = response.headers.location;
        response.resume();
        if (
          response.statusCode !== 303 ||
          !location ||
          ![
            'app#xj-entered',
            'login#xj-error',
            'login#xj-disabled',
            'login#xj-pending',
            'login#xj-denied',
          ].some((path) => base + path === location)
        )
          return fail();
        if (response.headers['set-cookie'])
          res.setHeader('Set-Cookie', response.headers['set-cookie']);
        res.writeHead(303, { Location: location });
        res.end();
      },
    );
    upstream.on('timeout', () => upstream.destroy());
    upstream.on('error', fail);
    res.on('close', () => upstream.destroy());
    upstream.end();
  } catch {
    fail();
  }
  return true;
}

function runtimeConfigPlugin(environment: string, base: string, target: string): Plugin {
  const configPath = path.join(
    frontendRoot,
    'runtime-config',
    `runtime-config.${environment}.json`,
  );

  const config = runtimeConfigSchema.parse(JSON.parse(fs.readFileSync(configPath, 'utf8')));
  if (config.app.env !== environment) throw new Error('Runtime config does not match APP_ENV.');
  const escaped = config.app.name.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]!,
  );
  return {
    name: 'runtime-config',
    transformIndexHtml: (html) => html.replace('__PROJECT_TITLE__', () => escaped),
    writeBundle({ dir }) {
      if (!dir) throw new Error('Missing build output directory.');
      fs.copyFileSync(configPath, path.join(dir, 'runtime-config.json'));
      fs.writeFileSync(path.join(dir, 'BUILD_ENV'), environment + '\n');
      fs.writeFileSync(path.join(dir, 'PUBLIC_PATH'), base + '\n');
    },
    configureServer(server) {
      if (server.httpServer) Object.assign(server.httpServer, { maxHeaderSize: 32 * 1024 });
      server.middlewares.use((request, response, next) => {
        if (forwardEntry(request, response, base, target, config.auth.loginMode === 'xinjing'))
          return;
        const path = request.url?.split('?', 1)[0];
        if (path === base + 'login' || path === base + 'app') {
          response.setHeader('Referrer-Policy', 'no-referrer');
          // Vite 的 HTML 中间件稍后会写入 no-cache，仅在这两个落地地址保留 no-store。
          const setHeader = response.setHeader.bind(response);
          response.setHeader = (name, value) =>
            setHeader(name, name.toLowerCase() === 'cache-control' ? 'no-store' : value);
          response.setHeader('Cache-Control', 'no-store');
        }
        next();
      });
      server.middlewares.use(`${base}runtime-config.json`, (_request, response) => {
        response.statusCode = 200;
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        response.end(fs.readFileSync(configPath, 'utf8'));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const environment = process.env.APP_ENV ?? (supportedEnvironments.has(mode) ? mode : 'local');
  if (!supportedEnvironments.has(environment)) {
    throw new Error(`Unsupported APP_ENV: ${environment}`);
  }
  // Vite normally loads .env.local in every mode. Here it is exclusively the local environment.
  const values = parseEnv(fs.readFileSync(path.join(frontendRoot, `.env.${environment}`), 'utf8'));
  for (const file of ['.env.private', `.env.${environment}.local`]) {
    const source = path.join(frontendRoot, file);
    if (fs.existsSync(source)) Object.assign(values, parseEnv(fs.readFileSync(source, 'utf8')));
  }
  Object.assign(values, process.env);
  if (values.APP_ENV !== environment) throw new Error('Conflicting APP_ENV.');

  const port = Number(values.FRONTEND_PORT ?? 15010);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('FRONTEND_PORT must be an integer between 1 and 65535.');
  }
  const apiProxyTarget = values.API_PROXY_TARGET ?? 'http://127.0.0.1:15011';
  const agentProxyTarget = values.AGENT_PROXY_TARGET;
  for (const target of agentProxyTarget ? [apiProxyTarget, agentProxyTarget] : [apiProxyTarget]) {
    if (!/^https?:\/\/[A-Za-z0-9._-]+(?::[1-9]\d{0,4})?$/.test(target) || !URL.canParse(target)) {
      throw new Error('Proxy target must be an HTTP(S) origin without credentials or a path.');
    }
  }
  const paths = deploymentPaths(values.PUBLIC_PATH ?? '/');

  const proxy: Record<string, { target: string; rewrite?: (path: string) => string }> = {};
  // agent 模块代理必须排在通用 /api 规则之前；仅在配置 AGENT_PROXY_TARGET 时启用。
  if (agentProxyTarget) {
    proxy[`${paths.apiBaseUrl}/agent/`] = {
      target: agentProxyTarget,
      rewrite: (url) => rewriteAgentPath(url, paths.base),
    };
  }
  proxy[`^${paths.apiBaseUrl}(?:/|\\?|$)`] = {
    target: apiProxyTarget,
    rewrite: (url) => rewriteApiPath(url, paths.base),
  };
  proxy['/health'] = { target: apiProxyTarget };
  proxy['/metrics'] = { target: apiProxyTarget };

  return {
    base: paths.base,
    envDir: false,
    resolve: {
      alias: { '@': path.resolve(frontendRoot, 'src') },
      dedupe: ['react', 'react-dom', 'antd', 'react-markdown'],
    },
    plugins: [
      {
        name: 'public-api-boundary',
        configureServer(server) {
          server.middlewares.use((request, response, next) => {
            delete request.headers['x-agent-service-token'];
            const url = request.url ?? '';
            if (!allowProxyPath(url, paths.base, Boolean(agentProxyTarget))) {
              response.statusCode = 404;
              response.end();
              return;
            }
            if (url.startsWith(paths.apiBaseUrl + '/agent/')) {
              response.setHeader('Cache-Control', 'no-store');
            }
            next();
          });
        },
      },
      react(),
      runtimeConfigPlugin(environment, paths.base, apiProxyTarget),
    ],
    build: {
      manifest: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            const normalized = id.replaceAll('\\', '/');
            if (!normalized.includes('/node_modules/')) return undefined;
            if (/\/(?:rc-tree|rc-tree-select)\//.test(normalized)) return 'tree-vendor';
            if (/\/antd\/es\/tree\//.test(normalized)) return 'tree-vendor';
            if (/\/antd\/es\/pagination\//.test(normalized)) return 'pagination-vendor';
            if (/\/antd\/es\/table\//.test(normalized)) return 'table-vendor';
            if (/\/(?:antd|@ant-design|rc-[^/]+)\//.test(normalized)) return 'ui-vendor';
            if (/\/(?:react|react-dom|react-router)\//.test(normalized)) return 'react-vendor';
            if (normalized.includes('/@tanstack/')) return 'query-vendor';
            // Vite 把公式库与图表共用的依赖生成无 src 分块，用明确名称标出包来源。
            if (normalized.includes('/node_modules/katex/dist/katex.mjs'))
              return 'agent-render-katex';
            if (/\/(?:zod|dayjs)\//.test(normalized)) return 'data-vendor';
            return undefined;
          },
        },
      },
    },
    server: {
      // The Windows controller exclusively owns control.lock while probing Vite.
      watch: { ignored: ['**/.runtime/**'] },
      host: values.FRONTEND_HOST ?? '127.0.0.1',
      port,
      strictPort: true,
      proxy,
    },
  };
});
