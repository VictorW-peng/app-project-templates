import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { RuntimeStatesApi } from '../api/runtime-states-api';
import type { RuntimeStateDraft, RuntimeStateFilter } from '../model/runtime-state';

export const runtimeStateKeys = {
  all: ['runtime-states'] as const,
  list: (filter: RuntimeStateFilter) => [...runtimeStateKeys.all, 'list', filter] as const,
};

export function useRuntimeStates(api: RuntimeStatesApi, filter: RuntimeStateFilter) {
  return useQuery({ queryKey: runtimeStateKeys.list(filter), queryFn: () => api.list(filter) });
}

export function useCreateRuntimeState(api: RuntimeStatesApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: RuntimeStateDraft) => api.create(draft),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: runtimeStateKeys.all }),
  });
}

export function useUpdateRuntimeState(api: RuntimeStatesApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      version,
      draft,
    }: {
      id: number;
      version: number;
      draft: Partial<RuntimeStateDraft>;
    }) => api.update(id, version, draft),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: runtimeStateKeys.all }),
  });
}

export function useDeleteRuntimeState(api: RuntimeStatesApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, version }: { id: number; version: number }) => api.deleteItem(id, version),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: runtimeStateKeys.all }),
  });
}
