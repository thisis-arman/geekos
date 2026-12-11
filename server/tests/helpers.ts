/**
 * Test helpers: create people directly in the database and act as them over HTTP, with the
 * session cookie and CSRF header handled the way the real app does.
 */
import { type Role } from '@geekos/shared';
import { type Express } from 'express';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { createApp } from '../src/app';
import { hashPassword } from '../src/modules/auth/passwords';
import { User, type UserDoc } from '../src/modules/people/user.model';

export const app: Express = createApp({ version: 'test' });

export const TEST_PASSWORD = 'correct-horse-battery';

let counter = 0;

export async function createPerson(
  overrides: Partial<Omit<UserDoc, '_id'>> & { role?: Role } = {},
): Promise<UserDoc> {
  counter += 1;
  const user = await User.create({
    name: `Person ${counter} Test`,
    email: `person${counter}@adgeek.test`,
    role: 'member',
    timeZone: 'Asia/Dhaka',
    passwordHash: await hashPassword(TEST_PASSWORD),
    ...overrides,
  });
  return user.toObject();
}

/** A signed-in browser: keeps cookies and sends the CSRF header on every change. */
export class Client {
  constructor(
    readonly agent: InstanceType<typeof TestAgent>,
    private csrf: string,
  ) {}

  get(path: string) {
    return this.agent.get(`/api/v1${path}`);
  }
  post(path: string, body?: object) {
    return this.agent.post(`/api/v1${path}`).set('X-CSRF-Token', this.csrf).send(body);
  }
  patch(path: string, body?: object) {
    return this.agent.patch(`/api/v1${path}`).set('X-CSRF-Token', this.csrf).send(body);
  }
  put(path: string, body?: object) {
    return this.agent.put(`/api/v1${path}`).set('X-CSRF-Token', this.csrf).send(body);
  }
  /** Sends a file as the raw request body (backup restore). */
  upload(path: string, file: Buffer, headers: Record<string, string> = {}) {
    return this.agent
      .post(`/api/v1${path}`)
      .set('X-CSRF-Token', this.csrf)
      .set('Content-Type', 'application/gzip')
      .set(headers)
      .send(file);
  }
  delete(path: string, body?: object) {
    const request = this.agent.delete(`/api/v1${path}`).set('X-CSRF-Token', this.csrf);
    return body ? request.send(body) : request;
  }
}

function cookieValue(setCookie: string[] | string | undefined, name: string): string | undefined {
  const list = typeof setCookie === 'string' ? [setCookie] : (setCookie ?? []);
  const match = list.find((cookie) => cookie.startsWith(`${name}=`));
  return match?.split(';')[0]?.slice(name.length + 1);
}

/** A browser that has loaded the app but not signed in. */
export async function anonymousClient(): Promise<Client> {
  const agent = request.agent(app);
  const res = await agent.get('/api/v1/auth/me');
  const csrf = cookieValue(res.headers['set-cookie'], 'geekos_csrf');
  if (!csrf) throw new Error('No CSRF cookie was set');
  return new Client(agent, csrf);
}

export async function signIn(email: string, password = TEST_PASSWORD): Promise<Client> {
  const client = await anonymousClient();
  const res = await client.post('/auth/login', { email, password });
  if (res.status !== 200) throw new Error(`Sign-in failed: ${res.status} ${JSON.stringify(res.body)}`);
  return client;
}

/** Creates a person and signs them in. */
export async function signedInAs(
  overrides: Parameters<typeof createPerson>[0] = {},
): Promise<{ user: UserDoc; client: Client }> {
  const user = await createPerson(overrides);
  return { user, client: await signIn(user.email) };
}
