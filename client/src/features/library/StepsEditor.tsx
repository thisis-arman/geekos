import { type SopStep } from '@geekos/shared';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';

/** Edits a list of steps (title, required, minutes). Steps become subtasks. */
export function StepsEditor({ steps, onChange }: { steps: SopStep[]; onChange: (steps: SopStep[]) => void }) {
  const set = (index: number, patch: Partial<SopStep>) =>
    onChange(steps.map((step, at) => (at === index ? { ...step, ...patch } : step)));
  const move = (index: number, by: number) => {
    const next = [...steps];
    const [item] = next.splice(index, 1);
    if (item) next.splice(index + by, 0, item);
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {steps.map((step, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          <span className="w-5 text-right text-xs text-ink-muted">{index + 1}</span>
          <Input
            aria-label={`Step ${index + 1}`}
            className="min-w-40 flex-1"
            value={step.title}
            onChange={(event) => set(index, { title: event.target.value })}
          />
          <Input
            aria-label={`Minutes for step ${index + 1}`}
            type="number"
            min={1}
            placeholder="min"
            className="w-20"
            value={step.estimateMinutes ?? ''}
            onChange={(event) =>
              set(index, { estimateMinutes: event.target.value ? Number(event.target.value) : null })
            }
          />
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={step.required}
              onChange={(event) => set(index, { required: event.target.checked })}
            />{' '}
            Required
          </label>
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
            disabled={index === steps.length - 1}
            onClick={() => move(index, 1)}
          >
            <ArrowDown className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Remove step"
            onClick={() => onChange(steps.filter((_, at) => at !== index))}
          >
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        size="sm"
        onClick={() => onChange([...steps, { title: '', required: false, estimateMinutes: null }])}
      >
        <Plus className="size-4" /> Add step
      </Button>
    </div>
  );
}
