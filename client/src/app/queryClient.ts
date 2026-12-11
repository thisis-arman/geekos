import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api';

/** Shared cache settings: data is fresh for 30 s; client errors (4xx) are not retried. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) => !(error instanceof ApiError && error.status < 500) && failureCount < 2,
    },
  },
});
