import { createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router';

import { createAppRouteObjects } from '../app/modules/create-module-router';
import { deploymentPaths } from '../shared/config/deployment-paths';

export interface CreateRouterOptions {
  embedMode?: 'standalone' | 'iframe';
  loginPath?: string;
  initialEntries?: string[];
  routeOverrides?: RouteObject[];
}

export function createRouter(options: CreateRouterOptions = {}) {
  const routes =
    options.routeOverrides ??
    createAppRouteObjects({
      embedMode: options.embedMode ?? 'standalone',
      loginPath: options.loginPath ?? '/login',
    });

  if (options.initialEntries) {
    return createMemoryRouter(routes, { initialEntries: options.initialEntries });
  }

  return createBrowserRouter(routes, {
    basename: deploymentPaths(import.meta.env.BASE_URL).basename,
  });
}

export type AppRouter = ReturnType<typeof createRouter>;