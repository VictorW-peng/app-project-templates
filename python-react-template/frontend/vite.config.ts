import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { deploymentPaths, rewriteApiPath } from './src/shared/config/deployment-paths';

const frontendRoot = path.dirname(fileURLToPath(import.meta.url));
const supportedEnvironments = new Set(['local', 'test', 'production']);

function runtimeConfigPlugin(environment: string, base: string): Plugin {
  const configPath = path.join(
    frontendRoot,
    'runtime-config',
    `runtime-config.${environment}.json`,
  );

  return {
    name: 'runtime-config-development',
    configureServer(server) {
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
  const values = loadEnv(environment === 'local' ? 'development' : environment, frontendRoot, '');

  const port = Number(values.FRONTEND_PORT ?? 8002);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('FRONTEND_PORT must be an integer between 1 and 65535.');
  }
  const apiProxyTarget = values.API_PROXY_TARGET ?? 'http://127.0.0.1:8000';
  const paths = deploymentPaths(values.PUBLIC_PATH ?? '/');

  return {
    base: paths.base,
    plugins: [react(), runtimeConfigPlugin(environment, paths.base)],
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
            if (/\/(?:zod|dayjs)\//.test(normalized)) return 'data-vendor';
            return undefined;
          },
        },
      },
    },
    server: {
      host: values.FRONTEND_HOST ?? '127.0.0.1',
      port,
      strictPort: true,
      proxy: {
        [`^${paths.apiBaseUrl}(?:/|\\?|$)`]: {
          target: apiProxyTarget,
          rewrite: (url) => rewriteApiPath(url, paths.base),
        },
        '/health': apiProxyTarget,
        '/metrics': apiProxyTarget,
      },
    },
  };
});
