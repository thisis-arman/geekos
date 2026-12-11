import { type HealthReport } from '@geekos/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Polls the API health every 60 s; used on the start page while modules are being built. */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => api.get<HealthReport>('/health'),
    refetchInterval: 60_000,
    retry: false,
  });
}
