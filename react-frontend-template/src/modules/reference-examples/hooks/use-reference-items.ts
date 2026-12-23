import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ReferenceItemsApi } from '../api/reference-items-api';
import type { ReferenceItemDraft, ReferenceItemFilter } from '../model/reference-item';

export const referenceItemKeys = {
  all: ['reference-items'] as const,
  list: (filter: ReferenceItemFilter) => [...referenceItemKeys.all, 'list', filter] as const,
};

export function useReferenceItems(api: ReferenceItemsApi, filter: ReferenceItemFilter) {
  return useQuery({
    queryKey: referenceItemKeys.list(filter),
    queryFn: () => api.list(filter),
  });
}

export function useCreateReferenceItem(api: ReferenceItemsApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: ReferenceItemDraft) => api.create(draft),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: referenceItemKeys.all }),
  });
}

export function useUpdateReferenceItem(api: ReferenceItemsApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: ReferenceItemDraft }) => api.update(id, draft),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: referenceItemKeys.all }),
  });
}

export function useDeleteReferenceItem(api: ReferenceItemsApi) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteItem(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: referenceItemKeys.all }),
  });
}
