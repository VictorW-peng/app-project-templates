import { runtimeConfigSchema } from './runtime-config-schema';
import { deploymentPaths } from './deployment-paths';
import { projectIdentity } from './project-identity';
import packageMetadata from '../../../package.json';

// 页面与接口共用构建时应用根，后端地址由同源代理配置。
export function createAppConfig(environment: 'local' | 'test' | 'production', publicPath = import.meta.env.BASE_URL) {
  return runtimeConfigSchema.parse({
    app: {
      ...projectIdentity,
      env: environment,
      version: packageMetadata.version,
    },
    platform: {
      embedMode: 'standalone',
      enableThemeSync: true,
      enableAutoResize: true,
      postMessageOriginAllowlist:
        environment === 'local'
          ? ['http://127.0.0.1:8001', 'http://localhost:8001', 'http://127.0.0.1:18081']
          : [],
    },
    api: {
      baseUrl: deploymentPaths(publicPath).apiBaseUrl,
      timeoutMs: 10000,
    },
    auth: {
      required: true,
      loginPath: '/login',
    },
    integration: {
      defaultAdapter: 'native',
    },
    permissions: {
      localDefaults: [],
    },
    ui: {
      theme: 'light',
      brandColor: '#2563eb',
    },
    observability: {
      consoleLog: environment === 'local',
    },
  });
}
