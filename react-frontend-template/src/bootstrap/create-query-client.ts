import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { normalizeApiError } from '../shared/api/api-error';

export function createQueryClient(
  options: {
    onQueryError?: (error: unknown) => void;
    onMutationError?: (error: unknown) => void;
  } = {},
): QueryClient {
  // clear 会移除 Mutation，但已经发出的请求仍可能晚到，不能污染新身份的错误状态。
  const mutationCache = new MutationCache({
    onError(error, _variables, _context, mutation) {
      if (mutationCache.getAll().some((entry) => entry === mutation))
        options.onMutationError?.(error);
    },
  });
  return new QueryClient({
    queryCache: new QueryCache({ onError: options.onQueryError }),
    mutationCache,
    defaultOptions: {
      queries: {
        retry: (failures, error) => failures < 1 && normalizeApiError(error).retryable,
        refetchOnWindowFocus: false,
      },
    },
  });
}
