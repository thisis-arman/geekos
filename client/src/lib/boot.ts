/**
 * The boot data (me, settings, departments, sites, people) loaded once by the app shell and
 * read anywhere with these hooks. Inside the shell the data is always present.
 */
import { type BootView, type DepartmentView, type PersonSummary, type SiteView } from '@geekos/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from './api';

export const BOOT_KEY = ['boot'] as const;

export function useBootQuery() {
  return useQuery({
    queryKey: BOOT_KEY,
    queryFn: () => api.get<BootView>('/boot'),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useBoot(): BootView {
  const { data } = useBootQuery();
  if (!data) throw new Error('useBoot() was called outside the signed-in app shell');
  return data;
}

export function useMe() {
  return useBoot().me;
}

/** Lookup maps for showing names, colours and domains next to ids. */
export function useLookups() {
  const boot = useBoot();
  return useMemo(() => {
    const people = new Map<string, PersonSummary>(boot.people.map((person) => [person.id, person]));
    const departments = new Map<string, DepartmentView>(
      boot.departments.map((department) => [department.id, department]),
    );
    const sites = new Map<string, SiteView>(boot.sites.map((site) => [site.id, site]));
    return { people, departments, sites };
  }, [boot]);
}

/** Owner/Admin check for showing management controls; the API enforces the real rule. */
export function useIsManager(): boolean {
  const role = useMe().role;
  return role === 'owner' || role === 'admin';
}
