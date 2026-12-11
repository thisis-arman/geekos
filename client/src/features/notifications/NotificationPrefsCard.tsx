import {
  DEFAULT_CHANNELS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_TYPE_LABELS,
  NOTIFICATION_TYPES,
  type NotificationChannel,
  type NotificationType,
} from '@geekos/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { api } from '@/lib/api';
import { BOOT_KEY, useMe } from '@/lib/boot';
import { toastError } from '@/lib/forms';
import { PhoneAlerts } from './PhoneAlerts';

const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  inApp: 'In the app',
  email: 'Email',
  push: 'Phone',
};

/** PLUS-01: each person picks in-app, email or phone push for every kind of notification. */
export function NotificationPrefsCard() {
  const me = useMe();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (prefs: Partial<Record<NotificationType, Record<NotificationChannel, boolean>>>) =>
      api.patch<unknown>('/auth/me', { notificationPrefs: prefs }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BOOT_KEY }),
    onError: toastError,
  });
  const current = (type: NotificationType) => ({
    ...DEFAULT_CHANNELS[type],
    ...me.notificationPrefs?.[type],
  });
  return (
    <Card>
      <h2 className="font-semibold">Notifications</h2>
      <p className="mb-3 text-sm text-ink-muted">Choose how you hear about each thing.</p>
      <div className="mb-3">
        <PhoneAlerts />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink-muted">
              <th className="py-2 font-medium">When</th>
              {NOTIFICATION_CHANNELS.map((channel) => (
                <th key={channel} className="px-2 py-2 text-center font-medium">
                  {CHANNEL_LABELS[channel]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {NOTIFICATION_TYPES.map((type) => (
              <tr key={type}>
                <td className="py-2 pr-2">{NOTIFICATION_TYPE_LABELS[type]}</td>
                {NOTIFICATION_CHANNELS.map((channel) => (
                  <td key={channel} className="px-2 py-2 text-center">
                    <input
                      type="checkbox"
                      className="size-4 accent-accent"
                      aria-label={`${NOTIFICATION_TYPE_LABELS[type]}: ${CHANNEL_LABELS[channel]}`}
                      checked={current(type)[channel]}
                      onChange={(event) =>
                        save.mutate({ [type]: { ...current(type), [channel]: event.target.checked } })
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
