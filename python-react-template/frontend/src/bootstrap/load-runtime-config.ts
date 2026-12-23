import { runtimeConfigSchema, type RuntimeConfig } from '../shared/config/runtime-config-schema';
import { deploymentPaths } from '../shared/config/deployment-paths';

type RuntimeConfigResponse = {
  ok: boolean;
  status?: number;
  json: () => Promise<unknown>;
};

type RuntimeConfigFetcher = (input: string) => Promise<RuntimeConfigResponse>;

export class RuntimeConfigLoadError extends Error {
  constructor(
    public readonly code: 'runtime_config_fetch_failed' | 'runtime_config_invalid',
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'RuntimeConfigLoadError';
  }
}

export async function loadRuntimeConfig(options: {
  fetcher?: RuntimeConfigFetcher;
  url?: string;
  publicPath?: string;
} = {}): Promise<RuntimeConfig> {
  const fetcher = options.fetcher ?? fetch;
  const paths = deploymentPaths(options.publicPath ?? import.meta.env.BASE_URL);
  const url = options.url ?? `${paths.base}runtime-config.json`;
  const response = await fetcher(url);

  if (!response.ok) {
    throw new RuntimeConfigLoadError(
      'runtime_config_fetch_failed',
      `Failed to load runtime config from ${url}`,
      response.status,
    );
  }

  const data = await response.json();
  const result = runtimeConfigSchema.safeParse(data);

  if (!result.success) {
    throw new RuntimeConfigLoadError(
      'runtime_config_invalid',
      'Runtime config failed schema validation',
      result.error,
    );
  }

  const config = result.data;
  return config.api.baseUrl === '/api'
    ? { ...config, api: { ...config.api, baseUrl: paths.apiBaseUrl } }
    : config;
}
