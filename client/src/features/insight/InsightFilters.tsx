import { Input, Select } from '@/components/ui/Field';
import { useLookups, useMe } from '@/lib/boot';
import { type InsightFilters } from './insightApi';

/** CMD-02: date range and department. Leads only ever see their own department. */
export function InsightFilterBar({
  value,
  onChange,
  dates = true,
}: {
  value: InsightFilters;
  onChange: (next: InsightFilters) => void;
  dates?: boolean;
}) {
  const me = useMe();
  const { departments } = useLookups();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {dates && (
        <>
          <Input
            type="date"
            aria-label="From"
            className="w-auto"
            value={value.from ?? ''}
            onChange={(event) => onChange({ ...value, from: event.target.value || undefined })}
          />
          <span className="text-ink-muted">to</span>
          <Input
            type="date"
            aria-label="To"
            className="w-auto"
            value={value.to ?? ''}
            onChange={(event) => onChange({ ...value, to: event.target.value || undefined })}
          />
        </>
      )}
      {me.role !== 'lead' && (
        <Select
          aria-label="Department"
          className="w-auto"
          value={value.departmentId ?? ''}
          onChange={(event) => onChange({ ...value, departmentId: event.target.value || undefined })}
        >
          <option value="">All departments</option>
          {[...departments.values()].map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
