import webpush from 'web-push';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { overrideEnvForTests } from '../src/config/env';
import { notify } from '../src/modules/notifications';
import { PushSubscription } from '../src/modules/push/pushSubscription.model';
import { signedInAs } from './helpers';

const subscription = (n: number) => ({
  endpoint: `https://push.example.test/send/${n}`,
  keys: {
    p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
    auth: 'tBHItJI5svbpez7KI4CCXg',
  },
});

afterEach(() => vi.restoreAllMocks());

describe('phone push (PLUS-02)', () => {
  it('reports no key when VAPID is not set up', async () => {
    const member = await signedInAs({ role: 'member' });
    overrideEnvForTests({ VAPID_PUBLIC_KEY: undefined, VAPID_PRIVATE_KEY: undefined });
    expect((await member.client.get('/push/key')).body).toEqual({ publicKey: null });
  });

  it('stores subscriptions, pushes notifications that ask for push, and drops dead endpoints', async () => {
    const keys = webpush.generateVAPIDKeys();
    overrideEnvForTests({ VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey });
    const member = await signedInAs({ role: 'member' });
    expect((await member.client.post('/push/subscriptions', subscription(1))).status).toBe(204);
    expect((await member.client.post('/push/subscriptions', subscription(2))).status).toBe(204);
    expect(
      (
        await member.client.post('/push/subscriptions', {
          ...subscription(3),
          endpoint: 'http://insecure.test',
        })
      ).status,
    ).toBe(400);

    const sent: string[] = [];
    vi.spyOn(webpush, 'sendNotification').mockImplementation(async (target) => {
      sent.push(target.endpoint);
      if (target.endpoint.endsWith('/2')) throw Object.assign(new Error('Gone'), { statusCode: 410 });
      return { statusCode: 201, body: '', headers: {} };
    });
    // task_assigned pushes by default; task_approved does not.
    await notify({ userIds: [member.user._id], type: 'task_assigned', title: 'You got VG-1' });
    await notify({ userIds: [member.user._id], type: 'task_approved', title: 'Approved' });
    expect(sent.sort()).toEqual([subscription(1).endpoint, subscription(2).endpoint]);
    expect((await PushSubscription.find().lean()).map((row) => row.endpoint)).toEqual([
      subscription(1).endpoint,
    ]);

    await member.client.delete('/push/subscriptions', { endpoint: subscription(1).endpoint });
    expect(await PushSubscription.countDocuments()).toBe(0);
  });
});
