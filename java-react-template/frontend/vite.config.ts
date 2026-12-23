import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { deploymentPaths, rewriteApiPath } from './src/shared/config/deployment-paths';
import { projectIdentity } from './src/shared/config/project-identity';

const frontendRoot = path.dirname(fileURLToPath(import.meta.url));
const supportedEnvironments = new Set(['local', 'test', 'production']);

export default defineConfig(({ mode }) => {
  // Vite reserves the mode name local; development loads .env.local.
  const envMode = process.env.APP_ENV === 'local' ? 'development' : (process.env.APP_ENV ?? mode);
  const values = loadEnv(envMode, frontendRoot, '');
  const environment = process.env.APP_ENV ?? values.APP_ENV ?? 'local';
  if (!supportedEnvironments.has(environment)) {
    throw new Error(`Unsupported APP_ENV: ${environment}`);
  }

  const port = Number(values.FRONTEND_PORT ?? 8001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('FRONTEND_PORT must be an integer between 1 and 65535.');
  }
  const apiProxyTarget = values.API_PROXY_TARGET ?? 'http://127.0.0.1:8080';
  const paths = deploymentPaths(values.PUBLIC_PATH ?? '/');
  const title = projectIdentity.name.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);

  return {
    base: paths.base,
    plugins: [react(), {
      name: 'project-title',
      transformIndexHtml: (html) => html.replace('__PROJECT_TITLE__', () => title),
    }],
    define: { 'import.meta.env.APP_ENV': JSON.stringify(environment) },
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
        [`^${paths.apiBaseUrl}(?:[/?]|$)`]: {
          target: apiProxyTarget,
          rewrite: (requestPath) => rewriteApiPath(requestPath, paths.base),
        },
        '/health': apiProxyTarget,
        '/metrics': apiProxyTarget,
      },
    },
  };
});
