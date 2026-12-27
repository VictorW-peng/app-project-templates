import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '../../../shared/hooks/use-app-runtime';
import { getMembers, getOptions } from '../api/members';
import { getPending, getSources } from '../api/xinjing';
export function useMembers(page: number, enabled = true) {
  const { apiClient, config } = useAppRuntime();
  const withSources = config.auth.loginMode === 'xinjing';
  return useQuery({
    queryKey: ['members', page, withSources],
    enabled,
    queryFn: async ({ signal }) => {
      const result = await getMembers(apiClient, page, signal);
      const sources = withSources
        ? await getSources(
            apiClient,
            result.rows.map((member) => member.id),
            signal,
          )
        : undefined;
      return { ...result, sources };
    },
  });
}
export function usePending(page: number) {
  const { apiClient, config } = useAppRuntime();
  return useQuery({
    queryKey: ['members', 'pending', page],
    enabled: config.auth.loginMode === 'xinjing',
    queryFn: ({ signal }) => getPending(apiClient, page, signal),
  });
}
export function useOptions(enabled = true) {
  const { apiClient } = useAppRuntime();
  return useQuery({
    queryKey: ['role-options'],
    enabled,
    queryFn: ({ signal }) => getOptions(apiClient, signal),
    gcTime: 0,
  });
}
