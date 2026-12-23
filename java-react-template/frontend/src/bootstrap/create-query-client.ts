import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

export function createQueryClient(
  options: {
    onQueryError?: (error: unknown) => void;
    onMutationError?: (error: unknown) => void;
  } = {},
): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError: options.onQueryError }),
    mutationCache: new MutationCache({ onError: options.onMutationError }),
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}
