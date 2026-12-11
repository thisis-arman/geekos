import { LEAD_STAGE_OUTCOMES, type LeadStageOutcome, type PipelineView } from '@geekos/shared';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input, Select } from '@/components/ui/Field';
import { toastError } from '@/lib/forms';
import { useSavePipeline } from './leadsApi';

const OUTCOME_LABELS: Record<LeadStageOutcome, string> = { open: 'Open', won: 'Won', lost: 'Lost' };
const keyFor = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 30) || 'stage';

/** LEAD-02: a department's stages. Keys stay fixed once made, so renaming is safe. */
export function PipelineEditor({ pipeline, onClose }: { pipeline: PipelineView; onClose: () => void }) {
  const save = useSavePipeline(pipeline.departmentId);
  const [stages, setStages] = useState(pipeline.stages);
  const existing = new Set(pipeline.stages.map((stage) => stage.key));
  const set = (index: number, patch: Partial<PipelineView['stages'][number]>) =>
    setStages(stages.map((stage, at) => (at === index ? { ...stage, ...patch } : stage)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...stages];
    const [stage] = next.splice(index, 1);
    if (stage) next.splice(index + by, 0, stage);
    setStages(next);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Lead stages"
      footer={
        <Button
          loading={save.isPending}
          onClick={() => save.mutate(stages, { onSuccess: onClose, onError: toastError })}
        >
          Save
        </Button>
      }
    >
      <ul className="space-y-2">
        {stages.map((stage, index) => (
          <li key={index} className="flex items-center gap-2">
            <Input
              aria-label="Stage name"
              value={stage.label}
              onChange={(event) =>
                set(
                  index,
                  existing.has(stage.key)
                    ? { label: event.target.value }
                    : { label: event.target.value, key: keyFor(event.target.value) },
                )
              }
            />
            <Select
              aria-label="Outcome"
              className="w-28"
              value={stage.outcome}
              onChange={(event) => set(index, { outcome: event.target.value as LeadStageOutcome })}
            >
              {LEAD_STAGE_OUTCOMES.map((outcome) => (
                <option key={outcome} value={outcome}>
                  {OUTCOME_LABELS[outcome]}
                </option>
              ))}
            </Select>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Move up"
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              <ArrowUp className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Move down"
              disabled={index === stages.length - 1}
              onClick={() => move(index, 1)}
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Remove stage"
              onClick={() => setStages(stages.filter((_, at) => at !== index))}
            >
              <X className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        size="sm"
        className="mt-3"
        onClick={() =>
          setStages([...stages, { key: `stage_${stages.length + 1}`, label: '', outcome: 'open' }])
        }
      >
        <Plus className="size-4" /> Add stage
      </Button>
    </Dialog>
  );
}
