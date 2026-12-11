import { CURRENCIES, type SettingsView } from '@geekos/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Field';
import { useBoot } from '@/lib/boot';
import { WEEKDAY_NAMES } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useUpdateSettings } from './orgApi';

/** ORG-01 and ORG-06: Owner only. */
export function CompanySettings() {
  const { settings } = useBoot();
  const [draft, setDraft] = useState<SettingsView>(settings);
  const save = useUpdateSettings();
  const set = <K extends keyof SettingsView>(key: K, value: SettingsView[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const target = draft.companyTarget ?? { current: '', target: '', note: '' };

  const submit = () => {
    const { companyTarget, ...rest } = draft;
    const hasTarget = companyTarget && (companyTarget.current || companyTarget.target || companyTarget.note);
    save.mutate(
      { ...rest, companyTarget: hasTarget ? companyTarget : null },
      { onSuccess: () => toast.success('Company settings saved.'), onError: toastError },
    );
  };

  return (
    <div className="space-y-5">
      <Card className="grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Company</h2>
        <Field label="Company name">
          {(props) => (
            <Input {...props} value={draft.name} onChange={(event) => set('name', event.target.value)} />
          )}
        </Field>
        <Field label="Default time zone" hint="New people start with this.">
          {(props) => (
            <Input
              {...props}
              value={draft.defaultTimeZone}
              onChange={(event) => set('defaultTimeZone', event.target.value)}
            />
          )}
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium text-ink-soft">Weekend</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_NAMES.map((name, day) => (
              <label
                key={name}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-sm has-checked:border-accent has-checked:bg-accent-soft"
              >
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={draft.weekendDays.includes(day)}
                  onChange={(event) =>
                    set(
                      'weekendDays',
                      event.target.checked
                        ? [...draft.weekendDays, day].sort()
                        : draft.weekendDays.filter((value) => value !== day),
                    )
                  }
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Hours per day">
          {(props) => (
            <Input
              {...props}
              type="number"
              value={draft.hoursPerDay}
              onChange={(event) => set('hoursPerDay', Number(event.target.value))}
            />
          )}
        </Field>
        <Field label="Hours per month for cost" hint="Salary ÷ this = cost per hour.">
          {(props) => (
            <Input
              {...props}
              type="number"
              value={draft.monthlyCostHours}
              onChange={(event) => set('monthlyCostHours', Number(event.target.value))}
            />
          )}
        </Field>
        <Field label="Lead currency">
          {(props) => (
            <Select
              {...props}
              value={draft.leadCurrency}
              onChange={(event) => set('leadCurrency', event.target.value as SettingsView['leadCurrency'])}
            >
              {CURRENCIES.map((code) => (
                <option key={code}>{code}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Payroll currency">
          {(props) => (
            <Select
              {...props}
              value={draft.payrollCurrency}
              onChange={(event) =>
                set('payrollCurrency', event.target.value as SettingsView['payrollCurrency'])
              }
            >
              {CURRENCIES.map((code) => (
                <option key={code}>{code}</option>
              ))}
            </Select>
          )}
        </Field>
      </Card>

      <Card className="grid gap-4 sm:grid-cols-3">
        <h2 className="font-semibold sm:col-span-3">Time tracking</h2>
        <Field label="Stop timers after (hours)">
          {(props) => (
            <Input
              {...props}
              type="number"
              value={draft.timerCapMinutes / 60}
              onChange={(event) => set('timerCapMinutes', Math.round(Number(event.target.value) * 60))}
            />
          )}
        </Field>
        <Field label="Ask 'still working?' after (min)">
          {(props) => (
            <Input
              {...props}
              type="number"
              value={draft.idlePromptMinutes}
              onChange={(event) => set('idlePromptMinutes', Number(event.target.value))}
            />
          )}
        </Field>
        <Field label="Lock entries after (hours)">
          {(props) => (
            <Input
              {...props}
              type="number"
              value={draft.timeEntryLockHours}
              onChange={(event) => set('timeEntryLockHours', Number(event.target.value))}
            />
          )}
        </Field>
        <Field label="Check-in reminder (local time)">
          {(props) => (
            <Input
              {...props}
              type="time"
              value={draft.checkinReminderTime}
              onChange={(event) => set('checkinReminderTime', event.target.value)}
            />
          )}
        </Field>
        <Field label="Morning email at" hint="Daily summary emails (PLUS-05).">
          {(props) => (
            <Input
              {...props}
              type="time"
              value={draft.digestTime}
              onChange={(event) => set('digestTime', event.target.value)}
            />
          )}
        </Field>
        <Field label="Leave days carried to next year">
          {(props) => (
            <Input
              {...props}
              type="number"
              min={0}
              value={draft.leaveCarryOverDays}
              onChange={(event) => set('leaveCarryOverDays', Number(event.target.value))}
            />
          )}
        </Field>
      </Card>

      <Card className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <h2 className="font-semibold">Company target</h2>
          <p className="text-sm text-ink-muted">Only you see this.</p>
        </div>
        <Field label="Now">
          {(props) => (
            <Input
              {...props}
              value={target.current}
              onChange={(event) => set('companyTarget', { ...target, current: event.target.value })}
            />
          )}
        </Field>
        <Field label="Target">
          {(props) => (
            <Input
              {...props}
              value={target.target}
              onChange={(event) => set('companyTarget', { ...target, target: event.target.value })}
            />
          )}
        </Field>
        <Field label="Note">
          {(props) => (
            <Input
              {...props}
              value={target.note}
              onChange={(event) => set('companyTarget', { ...target, note: event.target.value })}
            />
          )}
        </Field>
      </Card>
      <Button onClick={submit} loading={save.isPending}>
        Save company settings
      </Button>
    </div>
  );
}
