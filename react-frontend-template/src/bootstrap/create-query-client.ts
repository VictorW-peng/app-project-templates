import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { normalizeApiError } from '../shared/api/api-error';

export function createQueryClient(
  options: {
    onQueryError?: (error: unknown) => void;
    onMutationError?: (error: unknown) => void;
  } = {},
): QueryClient {
  // clear 会移除已发出的 Query / Mutation，晚到的失败不能污染新会话的错误状态。
  const queryCache = new QueryCache({
    onError(error, query) {
      if (queryCache.get(query.queryHash) === query) options.onQueryError?.(error);
    },
  });
  const mutationCache = new MutationCache({
    onError(error, _variables, _context, mutation) {
      if (mutationCache.getAll().some((entry) => entry === mutation))
        options.onMutationError?.(error);
    },
  });
  return new QueryClient({
    queryCache,
    mutationCache,
    defaultOptions: {
      queries: {
        retry: (failures, error) => failures < 1 && normalizeApiError(error).retryable,
        refetchOnWindowFocus: false,
      },
    },
  });
}
