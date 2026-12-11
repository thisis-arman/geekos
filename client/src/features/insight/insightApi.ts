import {
  type ClientReportView,
  type CommandCenterView,
  type ReportView,
  type WallLinkStatus,
  type WallView,
} from '@geekos/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface InsightFilters {
  from?: string;
  to?: string;
  departmentId?: string;
}

export function insightParams(filters: InsightFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return params.toString();
}

/** Refreshes every minute (docs/03-data-flows.md, live updates). */
export const useCommandCenter = (filters: InsightFilters) =>
  useQuery({
    queryKey: ['insight', 'command-center', filters],
    queryFn: () => api.get<CommandCenterView>(`/insight/command-center?${insightParams(filters)}`),
    refetchInterval: 60_000,
  });

export const useReport = (filters: InsightFilters) =>
  useQuery({
    queryKey: ['insight', 'report', filters],
    queryFn: () => api.get<ReportView>(`/insight/report?${insightParams(filters)}`),
  });

export const useClientReport = (siteId: string, month: string) =>
  useQuery({
    queryKey: ['insight', 'client-report', siteId, month],
    queryFn: () => api.get<ClientReportView>(`/insight/client-report?siteId=${siteId}&month=${month}`),
  });

export const useWall = () =>
  useQuery({
    queryKey: ['insight', 'wall'],
    queryFn: () => api.get<WallView>('/insight/wall'),
    refetchInterval: 30_000,
  });

/** WALL-02: the TV link works without signing in; the token is in the address. */
export const usePublicWall = (token: string) =>
  useQuery({
    queryKey: ['wall', token],
    queryFn: () => api.get<WallView>(`/wall/${encodeURIComponent(token)}`),
    refetchInterval: 30_000,
    retry: 1,
  });

export const useWallLink = () =>
  useQuery({
    queryKey: ['insight', 'wall-link'],
    queryFn: () => api.get<WallLinkStatus>('/insight/wall-link'),
  });
