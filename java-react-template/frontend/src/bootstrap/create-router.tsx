import { createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router';

import { createAppRouteObjects } from '../app/routes/app-routes';
import { deploymentPaths } from '../shared/config/deployment-paths';

export function createRouter(options: {
  initialEntries?: string[];
  routeOverrides?: RouteObject[];
  publicPath?: string;
} = {}) {
  const routes = options.routeOverrides ?? createAppRouteObjects();
  const { basename } = deploymentPaths(options.publicPath ?? import.meta.env.BASE_URL);

  if (options.initialEntries) {
    return createMemoryRouter(routes, { initialEntries: options.initialEntries, basename });
  }

  return createBrowserRouter(routes, { basename });
}

export type AppRouter = ReturnType<typeof createRouter>;
