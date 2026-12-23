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

/** 用所选环境 runtime-config 的应用名替换 index.html 标题占位符。 */
function projectTitlePlugin(environment: string): Plugin {
  const configPath = path.join(frontendRoot, 'runtime-config', `runtime-config.${environment}.json`);
  let title = 'App';
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { app?: { name?: string } };
    title = parsed.app?.name ?? title;
  } catch {
    // 配置缺失时保留默认标题；构建由后续 schema 校验兜底。
  }
  const escaped = title.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!);
  return {
    name: 'project-title',
    transformIndexHtml: (html) => html.replace('__PROJECT_TITLE__', () => escaped),
  };
}

export default defineConfig(({ mode }) => {
  const environment = process.env.APP_ENV ?? (supportedEnvironments.has(mode) ? mode : 'local');
  if (!supportedEnvironments.has(environment)) {
    throw new Error(`Unsupported APP_ENV: ${environment}`);
  }
  const values = loadEnv(environment === 'local' ? 'development' : environment, frontendRoot, '');

  const port = Number(values.FRONTEND_PORT ?? 15010);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('FRONTEND_PORT must be an integer between 1 and 65535.');
  }
  const apiProxyTarget = values.API_PROXY_TARGET ?? 'http://127.0.0.1:15011';
  const agentProxyTarget = values.AGENT_PROXY_TARGET;
  const paths = deploymentPaths(values.PUBLIC_PATH ?? '/');

  const proxy: Record<string, { target: string; rewrite?: (path: string) => string }> = {};
  // agent 模块代理必须排在通用 /api 规则之前；仅在配置 AGENT_PROXY_TARGET 时启用。
  if (agentProxyTarget) {
    proxy[`${paths.apiBaseUrl}/agent/`] = {
      target: agentProxyTarget,
      rewrite: (url) => `/api/${url.slice((paths.apiBaseUrl + '/agent/').length)}`,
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
    resolve: { alias: { '@': path.resolve(frontendRoot, 'src') }, dedupe: ['react', 'react-dom', 'antd', 'react-markdown'] },
    plugins: [
      react(),
      runtimeConfigPlugin(environment, paths.base),
      projectTitlePlugin(environment),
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
      proxy,
    },
  };
});