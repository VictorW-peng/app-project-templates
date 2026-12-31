export const browserApiPath = /^\/(?:[A-Za-z0-9_-]+\/)*api$/;

export function deploymentPaths(publicPath = '/') {
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]*$/.test(publicPath)) {
    throw new Error('PUBLIC_PATH must be / or an absolute path such as /aiapp/orders/.');
  }
  const base = publicPath.endsWith('/') ? publicPath : `${publicPath}/`;
  return {
    base,
    basename: base === '/' ? '/' : base.slice(0, -1),
    apiBaseUrl: `${base}api`,
  };
}

/** Vite 依原请求匹配代理，先拒绝与上游规范化结果有歧义的路径，保留原查询串。 */
export function allowProxyPath(url: string, base: string, hasAgent: boolean) {
  const raw = url.split('?', 1)[0];
  let path: string;
  try {
    path = decodeURIComponent(raw);
  } catch {
    return false;
  }
  if (/[%\\;?#]|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(path) || /%2f/i.test(raw)) return false;
  if (/^\/mcp(?:\/|$)/i.test(path)) return false;
  if (!path.startsWith(base)) return true;
  const local = path.slice(base.length);
  if (/^(?:api\/)?(?:agent\/)?(?:api\/)?(?:internal|mcp)(?:\/|$)/i.test(local)) return false;
  if (/^api\/actuator(?:\/|$)/i.test(local)) return false;
  if (/^api\/agent(?:\/|$)/i.test(local)) return hasAgent && raw.startsWith(base + 'api/agent/');
  return true;
}

/** 独立助手服务的 API 根。与业务后端同端口时由装配方显式选择保留 agent 段。 */
export function rewriteAgentPath(
  path: string,
  publicPath: string,
  mode: 'service' | 'shared' = 'service',
) {
  const { base } = deploymentPaths(publicPath);
  const upstream = path.slice(base.length - 1);
  return mode === 'shared' ? upstream : upstream.replace(/^\/api\/agent\//, '/api/');
}

export function rewriteApiPath(path: string, publicPath: string) {
  const { base } = deploymentPaths(publicPath);
  const upstream = path.slice(base.length - 1);
  return upstream.replace(/^\/api\/health(?=\/|\?|$)/, '/health');
}
