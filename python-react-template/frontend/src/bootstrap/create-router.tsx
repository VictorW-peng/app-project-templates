import { createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router';

import { createAppRouteObjects } from '../app/routes/app-routes';
import { deploymentPaths } from '../shared/config/deployment-paths';

export function createRouter(options: {
  initialEntries?: string[];
  routeOverrides?: RouteObject[];
} = {}) {
  const routes = options.routeOverrides ?? createAppRouteObjects();

  if (options.initialEntries) {
    return createMemoryRouter(routes, { initialEntries: options.initialEntries });
  }

  return createBrowserRouter(routes, {
    basename: deploymentPaths(import.meta.env.BASE_URL).basename,
  });
}

export type AppRouter = ReturnType<typeof createRouter>;
