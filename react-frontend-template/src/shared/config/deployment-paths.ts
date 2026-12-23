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

export function rewriteApiPath(path: string, publicPath: string) {
  const { base } = deploymentPaths(publicPath);
  const upstream = path.slice(base.length - 1);
  return upstream.replace(/^\/api\/health(?=\/|\?|$)/, '/health');
}
