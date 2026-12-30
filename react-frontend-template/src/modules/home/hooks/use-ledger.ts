import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '../../../shared/hooks/use-app-runtime';
import { getLedger } from '../api/ledger';

export function useLedger(enabled: boolean) {
  const { apiClient } = useAppRuntime();
  return useQuery({
    queryKey: ['business', 'example'],
    queryFn: ({ signal }) => getLedger(apiClient, signal),
    enabled,
    gcTime: 0,
  });
}
