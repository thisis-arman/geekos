/**
 * Installable app and phone alerts (PLUS-02): registers the service worker, subscribes this
 * browser to push, and shows the running-timer notification with a Stop button.
 */
import { api } from './api';

export const pushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

/** VAPID keys are base64url; the browser wants raw bytes. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

/** Asks permission, subscribes this browser and tells the server. */
export async function enablePush(): Promise<'enabled' | 'denied' | 'unavailable'> {
  if (!pushSupported()) return 'unavailable';
  const { publicKey } = await api.get<{ publicKey: string | null }>('/push/key');
  if (!publicKey) return 'unavailable';
  if ((await Notification.requestPermission()) !== 'granted') return 'denied';
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(publicKey),
    }));
  await api.post<void>('/push/subscriptions', subscription.toJSON());
  return 'enabled';
}

export async function disablePush(): Promise<void> {
  const subscription = await currentPushSubscription();
  if (!subscription) return;
  await api.delete<void>('/push/subscriptions', { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

const TIMER_TAG = 'geekos-timer';

/** Shows (or clears) a quiet notification for the running timer, with a Stop button. */
export async function showTimerNotification(timer: { taskTitle: string } | null): Promise<void> {
  if (!pushSupported() || Notification.permission !== 'granted') return;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return;
  for (const notification of await registration.getNotifications({ tag: TIMER_TAG })) notification.close();
  if (!timer) return;
  await registration.showNotification('Timer running', {
    body: timer.taskTitle,
    tag: TIMER_TAG,
    icon: '/icon-192.png',
    silent: true,
    requireInteraction: true,
    data: { link: '/time' },
    // `actions` is not in every TypeScript DOM lib yet.
    ...({ actions: [{ action: 'stop-timer', title: 'Stop timer' }] } as object),
  });
}
