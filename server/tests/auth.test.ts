import { type ApiErrorBody, type LoginResult, type MeView } from '@geekos/shared';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { overrideEnvForTests } from '../src/config/env';
import { setMailSender, type MailMessage } from '../src/lib/mailer';
import { totpCode } from '../src/lib/totp';
import { Activity } from '../src/modules/activity/activity.model';
import { Session } from '../src/modules/auth/session.model';
import { User } from '../src/modules/people/user.model';
import { anonymousClient, app, createPerson, signIn, signedInAs, TEST_PASSWORD } from './helpers';

const code = (res: { body: unknown }) => (res.body as ApiErrorBody).error.code;

afterEach(() => {
  setMailSender(null);
  overrideEnvForTests({ OWNER_MFA_REQUIRED: false });
});

describe('sign-in (AUTH-01)', () => {
  it('signs in with the right password and returns the person without secrets', async () => {
    const user = await createPerson({ name: 'Irfan Uddin' });
    const client = await anonymousClient();
    const res = await client.post('/auth/login', {
      email: user.email.toUpperCase(),
      password: TEST_PASSWORD,
    });
    const result = res.body as LoginResult;
    expect(res.status).toBe(200);
    expect(result.status).toBe('signed_in');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|secret/);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/geekos_sid=.+HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const me = await client.get('/auth/me');
    expect((me.body as MeView).name).toBe('Irfan Uddin');
  });

  it('uses the same answer for an unknown email, a wrong password and an inactive account', async () => {
    const inactive = await createPerson({ status: 'inactive' });
    const known = await createPerson();
    const client = await anonymousClient();
    const answers = await Promise.all([
      client.post('/auth/login', { email: 'nobody@adgeek.test', password: TEST_PASSWORD }),
      client.post('/auth/login', { email: known.email, password: 'wrong-password-123' }),
      client.post('/auth/login', { email: inactive.email, password: TEST_PASSWORD }),
    ]);
    for (const res of answers) {
      expect(res.status).toBe(401);
      expect(code(res)).toBe('INVALID_CREDENTIALS');
    }
  });

  it('keeps a 30-day cookie only with "remember me"', async () => {
    const user = await createPerson();
    const short = await (
      await anonymousClient()
    ).post('/auth/login', { email: user.email, password: TEST_PASSWORD });
    expect(String(short.headers['set-cookie'])).not.toMatch(/Expires=/);
    const long = await (
      await anonymousClient()
    ).post('/auth/login', { email: user.email, password: TEST_PASSWORD, rememberMe: true });
    expect(String(long.headers['set-cookie'])).toMatch(/geekos_sid=[^;]+;.*Expires=/);
  });

  it('refuses changes without the CSRF header', async () => {
    const { client } = await signedInAs();
    const res = await client.agent.post('/api/v1/auth/logout-all');
    expect(res.status).toBe(403);
    expect(code(res)).toBe('CSRF_MISMATCH');
  });
});

describe('lockout and rate limits (AUTH-06, NFR-13)', () => {
  it('locks the account for 15 minutes after 5 wrong passwords', async () => {
    const user = await createPerson();
    const client = await anonymousClient();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await client.post('/auth/login', { email: user.email, password: 'wrong-password-123' });
    }
    const stored = await User.findById(user._id).lean();
    expect(stored?.lockedUntil?.getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
    expect(await Activity.exists({ action: 'account.locked' })).toBeTruthy();
    // Another IP so the per-IP limit does not hide the lock.
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '198.51.100.7')
      .set('Cookie', 'geekos_csrf=t')
      .set('X-CSRF-Token', 't')
      .send({ email: user.email, password: TEST_PASSWORD });
    expect(code(res)).toBe('ACCOUNT_LOCKED');
  });

  it('allows 5 sign-in attempts per account and IP in 15 minutes', async () => {
    const user = await createPerson();
    const client = await anonymousClient();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await client.post('/auth/login', { email: user.email, password: `wrong-password-${attempt}` });
    }
    const res = await client.post('/auth/login', { email: user.email, password: 'wrong-password-x' });
    expect(res.status).toBe(429);
  });
});

describe('sessions (AUTH-02)', () => {
  it('signs out on this device only', async () => {
    const user = await createPerson();
    const laptop = await signIn(user.email);
    const phone = await signIn(user.email);
    expect((await laptop.post('/auth/logout')).status).toBe(204);
    expect((await laptop.get('/auth/me')).status).toBe(401);
    expect((await phone.get('/auth/me')).status).toBe(200);
  });

  it('signs out on all devices', async () => {
    const user = await createPerson();
    const laptop = await signIn(user.email);
    const phone = await signIn(user.email);
    expect((await laptop.get('/auth/sessions')).body).toHaveLength(2);
    await laptop.post('/auth/logout-all');
    expect((await phone.get('/auth/me')).status).toBe(401);
    expect(await Session.countDocuments({ userId: user._id })).toBe(0);
  });

  it('stores only a hash of the session token', async () => {
    const user = await createPerson();
    const client = await anonymousClient();
    const res = await client.post('/auth/login', { email: user.email, password: TEST_PASSWORD });
    const token = /geekos_sid=([^;]+)/.exec(String(res.headers['set-cookie']))?.[1];
    const session = await Session.findOne({ userId: user._id }).lean();
    expect(token).toBeTruthy();
    expect(session?.tokenHash).not.toBe(token);
    expect(session?.tokenHash).toHaveLength(64);
  });
});

describe('passwords (AUTH-03, AUTH-04, AUTH-05)', () => {
  it('changes the password and refuses short or common ones', async () => {
    const { user, client } = await signedInAs();
    const short = await client.post('/auth/password', {
      currentPassword: TEST_PASSWORD,
      newPassword: 'short',
    });
    expect(code(short)).toBe('WEAK_PASSWORD');
    const common = await client.post('/auth/password', {
      currentPassword: TEST_PASSWORD,
      newPassword: 'password123',
    });
    expect(code(common)).toBe('WEAK_PASSWORD');
    const ok = await client.post('/auth/password', {
      currentPassword: TEST_PASSWORD,
      newPassword: 'a-much-better-secret',
    });
    expect(ok.status).toBe(204);
    await expect(signIn(user.email, 'a-much-better-secret')).resolves.toBeTruthy();
  });

  it('makes a person with a temporary password change it before anything else', async () => {
    const { client } = await signedInAs({ mustChangePassword: true });
    const me = await client.get('/auth/me');
    expect((me.body as MeView).mustChangePassword).toBe(true);
    const blocked = await client.get('/people');
    expect(code(blocked)).toBe('PASSWORD_CHANGE_REQUIRED');
    await client.post('/auth/password', { currentPassword: TEST_PASSWORD, newPassword: 'my-own-new-secret' });
    expect((await client.get('/people')).status).toBe(200);
  });

  it('emails a one-time reset link valid for 30 minutes, without revealing unknown emails', async () => {
    const sent: MailMessage[] = [];
    setMailSender({ sendMail: async (message) => sent.push(message) });
    const user = await createPerson();
    const client = await anonymousClient();
    expect((await client.post('/auth/password/forgot', { email: 'nobody@adgeek.test' })).status).toBe(204);
    expect(sent).toHaveLength(0);
    await client.post('/auth/password/forgot', { email: user.email });
    expect(sent).toHaveLength(1);
    const token = decodeURIComponent(/token=([^\s"&<]+)/.exec(sent[0]?.text ?? '')?.[1] ?? '');

    const reset = await client.post('/auth/password/reset', { token, newPassword: 'fresh-start-secret' });
    expect(reset.status).toBe(204);
    const again = await client.post('/auth/password/reset', { token, newPassword: 'another-fresh-secret' });
    expect(code(again)).toBe('INVALID_RESET_LINK');
    await expect(signIn(user.email, 'fresh-start-secret')).resolves.toBeTruthy();
  });
});

describe('two-step sign-in (AUTH-07)', () => {
  async function turnOnMfa(client: Awaited<ReturnType<typeof signIn>>) {
    const setup = await client.post('/auth/mfa/setup');
    const secret = (setup.body as { secret: string }).secret;
    const confirm = await client.post('/auth/mfa/confirm', {
      code: totpCode(secret, Math.floor(Date.now() / 30_000)),
    });
    expect(confirm.status).toBe(200);
    return { secret, recoveryCodes: (confirm.body as { recoveryCodes: string[] }).recoveryCodes };
  }

  it('asks for the app code after the password, then signs in', async () => {
    const { user, client } = await signedInAs();
    const { secret } = await turnOnMfa(client);

    const browser = await anonymousClient();
    const first = await browser.post('/auth/login', { email: user.email, password: TEST_PASSWORD });
    expect((first.body as LoginResult).status).toBe('mfa_required');
    expect((await browser.get('/people')).status).toBe(401);
    expect(code(await browser.post('/auth/login/mfa', { code: '000000' }))).toBe('INVALID_MFA_CODE');
    const second = await browser.post('/auth/login/mfa', {
      code: totpCode(secret, Math.floor(Date.now() / 30_000)),
    });
    expect((second.body as LoginResult).status).toBe('signed_in');
    expect((await browser.get('/people')).status).toBe(200);
  });

  it('accepts each recovery code once', async () => {
    const { user, client } = await signedInAs();
    const { recoveryCodes } = await turnOnMfa(client);
    const recovery = recoveryCodes[0] ?? '';
    const browser = await anonymousClient();
    await browser.post('/auth/login', { email: user.email, password: TEST_PASSWORD });
    expect((await browser.post('/auth/login/mfa', { code: recovery })).status).toBe(200);
    const other = await anonymousClient();
    await other.post('/auth/login', { email: user.email, password: TEST_PASSWORD });
    expect(code(await other.post('/auth/login/mfa', { code: recovery }))).toBe('INVALID_MFA_CODE');
  });

  it('requires the Owner to turn it on before using the app', async () => {
    overrideEnvForTests({ OWNER_MFA_REQUIRED: true });
    const { client } = await signedInAs({ role: 'owner' });
    expect((await client.get('/auth/me')).body).toMatchObject({ mustSetUpMfa: true });
    expect(code(await client.get('/people'))).toBe('MFA_REQUIRED');
    await turnOnMfa(client);
    expect((await client.get('/people')).status).toBe(200);
    expect((await client.post('/auth/mfa/disable', { password: TEST_PASSWORD })).status).toBe(403);
  });
});
