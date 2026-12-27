import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '../../../shared/hooks/use-app-runtime';
import { getPermissions, getRoles } from '../api/roles';
export function useRoles(page: number) {
  const { apiClient } = useAppRuntime();
  const roles = useQuery({
    queryKey: ['roles', page],
    queryFn: ({ signal }) => getRoles(apiClient, page, signal),
  });
  const catalog = useQuery({
    queryKey: ['permissions'],
    queryFn: ({ signal }) => getPermissions(apiClient, signal),
  });
  return { roles, catalog };
}
