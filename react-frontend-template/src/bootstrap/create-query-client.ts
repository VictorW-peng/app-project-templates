import { MutationCache, notifyManager, QueryCache, QueryClient } from '@tanstack/react-query';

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

// 只在本次复核期间暂存数据，不恢复旧请求、错误或写操作。
export function captureQueries(client: QueryClient) {
  const cache = client.getQueryCache();
  const saved = cache.getAll().map((query) => ({
    query,
    data: query.state.data,
    updatedAt: query.state.dataUpdatedAt,
  }));
  return () => {
    notifyManager.batch(() => {
      for (const { query, data, updatedAt } of saved) {
        const { queryKey, queryHash, gcTime, meta } = query;
        const observers = [...query.observers];
        if (data !== undefined && (gcTime > 0 || observers.length)) {
          const restored = cache.build(client, { queryKey, queryHash, gcTime, meta });
          restored.setData(data, { updatedAt, manual: true });
          restored.invalidate();
        }
        // Suspense 隐藏的组件可能仍订阅已被清除的查询。重新绑定时由观察者决定是否刷新。
        for (const observer of observers) observer.setOptions(observer.options);
      }
    });
  };
}
