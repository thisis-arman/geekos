import { LEAD_FILTERS, type LeadFilter, type LeadView, type PipelineView } from '@geekos/shared';
import { Download, Plus, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, EmptyState, QueryView } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { PageHeader, Stat, Tabs } from '@/components/ui/Layout';
import { useLookups, useMe } from '@/lib/boot';
import { formatDay, formatMoney } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { LeadDialog } from './LeadDialog';
import { leadParams, useLeadMonth, useLeads, usePipeline, useUpdateLead } from './leadsApi';
import { PipelineEditor } from './PipelineEditor';

const FILTER_LABELS: Record<LeadFilter, string> = {
  month: 'This month',
  open: 'All open',
  won: 'Won',
  lost: 'Lost',
  all: 'Everything',
};
const OUTCOME_TONES = { open: undefined, won: 'good', lost: 'bad' } as const;

/** LEAD-01–05: one department's leads, with the month at a glance. */
export function LeadsPage() {
  const me = useMe();
  const { departments } = useLookups();
  const [departmentId, setDepartmentId] = useState(me.departmentId ?? [...departments.keys()][0] ?? '');
  const [filter, setFilter] = useState<LeadFilter>('month');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<LeadView | 'new' | null>(null);
  const [stagesOpen, setStagesOpen] = useState(false);
  const pipeline = usePipeline(departmentId);
  const query = { departmentId, filter, q: q.trim() || undefined };
  const leads = useLeads(query);
  const canPickDepartment = me.role === 'owner' || me.role === 'admin';
  if (!departmentId)
    return (
      <EmptyState title="No department yet">
        Leads belong to a department. Ask an Admin to add you to one.
      </EmptyState>
    );
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title="Leads"
        subtitle="Every enquiry, where it came from, and where it stands."
        actions={
          <div className="flex gap-2">
            {pipeline.data?.canEdit && (
              <Button variant="secondary" onClick={() => setStagesOpen(true)}>
                <Settings2 className="size-4" /> Stages
              </Button>
            )}
            <Button onClick={() => setEditing('new')} disabled={!pipeline.data}>
              <Plus className="size-4" /> New lead
            </Button>
          </div>
        }
      />
      {canPickDepartment && (
        <Select
          aria-label="Department"
          className="w-auto"
          value={departmentId}
          onChange={(event) => setDepartmentId(event.target.value)}
        >
          {[...departments.values()].map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </Select>
      )}
      <MonthSummary departmentId={departmentId} />
      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          label="Lead filters"
          tabs={LEAD_FILTERS.map((value) => ({ value, label: FILTER_LABELS[value] }))}
          value={filter}
          onChange={setFilter}
        />
        <Input
          aria-label="Search leads"
          placeholder="Search name, phone, area…"
          className="ml-auto w-56"
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
        <a href={`/api/v1/leads/export.csv?${leadParams(query)}`} download>
          <Button variant="secondary" size="sm">
            <Download className="size-4" /> CSV
          </Button>
        </a>
      </div>
      {pipeline.data && (
        <QueryView
          query={leads}
          empty={<EmptyState title="No leads here">Add one, or connect a website form.</EmptyState>}
        >
          {(rows) => <LeadList rows={rows} pipeline={pipeline.data} onOpen={setEditing} />}
        </QueryView>
      )}
      {editing && pipeline.data && (
        <LeadDialog
          departmentId={departmentId}
          pipeline={pipeline.data}
          lead={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {stagesOpen && pipeline.data && (
        <PipelineEditor pipeline={pipeline.data} onClose={() => setStagesOpen(false)} />
      )}
    </div>
  );
}

function MonthSummary({ departmentId }: { departmentId: string }) {
  const month = useLeadMonth(departmentId);
  const { sites } = useLookups();
  const data = month.data;
  if (!data) return null;
  const change = data.newLeads - data.newLastMonth;
  const total = data.byStage.reduce((sum, stage) => sum + stage.count, 0) || 1;
  const stageColors = { open: '#1a47d6', won: '#16a34a', lost: '#9ca3af' };
  return (
    <Card>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="New this month"
          value={
            <>
              {data.newLeads}{' '}
              <span className={`text-sm ${change >= 0 ? 'text-good' : 'text-bad'}`}>
                {change >= 0 ? '+' : ''}
                {change} vs last
              </span>
            </>
          }
        />
        <Stat label="Sent to partners" value={data.partnerPct === null ? '—' : `${data.partnerPct}%`} />
        <Stat
          label="Jobs won"
          value={
            <>
              {data.won}
              {data.wonValue.map((value) => (
                <span key={value.currency} className="ml-1 text-sm text-ink-muted">
                  {formatMoney(value.amount, value.currency)}
                </span>
              ))}
            </>
          }
        />
        <Stat label="Win rate" value={data.winRate === null ? '—' : `${data.winRate}%`} />
      </div>
      <div
        className="mt-4 flex h-3 overflow-hidden rounded-full bg-canvas"
        role="img"
        aria-label="Leads by stage"
      >
        {data.byStage
          .filter((stage) => stage.count)
          .map((stage, index) => (
            <div
              key={stage.key}
              title={`${stage.label}: ${stage.count}`}
              style={{
                width: `${(stage.count / total) * 100}%`,
                background: stageColors[stage.outcome],
                opacity: stage.outcome === 'open' ? 1 - index * 0.15 : 1,
              }}
            />
          ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        {data.byStage.map((stage) => (
          <span key={stage.key}>
            {stage.label} {stage.count}
          </span>
        ))}
        <span className="ml-auto">
          {data.bySite
            .map((row) => `${row.siteId ? (sites.get(row.siteId)?.domain ?? '—') : 'No site'} ${row.count}`)
            .join(' · ')}
        </span>
      </div>
    </Card>
  );
}

function LeadList({
  rows,
  pipeline,
  onOpen,
}: {
  rows: LeadView[];
  pipeline: PipelineView;
  onOpen: (lead: LeadView) => void;
}) {
  const { people, sites } = useLookups();
  const update = useUpdateLead();
  return (
    <Card className="p-0">
      <ul className="divide-y divide-line">
        {rows.map((lead) => (
          <li key={lead.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(lead)}>
              <span className="block truncate font-semibold hover:underline">
                {lead.customer.name}
                {lead.area && <span className="font-normal text-ink-muted"> · {lead.area}</span>}
              </span>
              <span className="block truncate text-sm text-ink-muted">
                {formatDay(lead.receivedDay)} · {lead.job ?? 'No job yet'}
                {lead.siteId && ` · ${sites.get(lead.siteId)?.domain ?? ''}`}
                {lead.ownerId && ` · ${people.get(lead.ownerId)?.name ?? ''}`}
              </span>
            </button>
            {lead.value && (
              <span className="font-mono text-sm">{formatMoney(lead.value.amount, lead.value.currency)}</span>
            )}
            {lead.followUpDue && <Badge tone="warn">Follow up</Badge>}
            {lead.stale && !lead.followUpDue && <Badge tone="warn">3+ days quiet</Badge>}
            {lead.source === 'webhook' && <Badge>Website</Badge>}
            <Select
              aria-label={`Stage for ${lead.customer.name}`}
              className="w-36"
              value={lead.stageKey}
              onChange={(event) =>
                update.mutate(
                  { id: lead.id, input: { stageKey: event.target.value } },
                  { onError: toastError },
                )
              }
            >
              {pipeline.stages.map((stage) => (
                <option key={stage.key} value={stage.key}>
                  {stage.label}
                </option>
              ))}
            </Select>
            <Badge tone={OUTCOME_TONES[lead.outcome]}>{lead.outcome}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
