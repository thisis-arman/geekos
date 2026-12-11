/**
 * Runs before every test file: connects to a fresh database, builds all indexes (unique
 * rules are part of the behaviour under test), and empties every collection between tests.
 */
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../src/config/db';

process.env.NODE_ENV = 'test';
// Most tests sign in as the Owner without an authenticator app; the MFA tests turn this on.
process.env.OWNER_MFA_REQUIRED = 'false';

beforeAll(async () => {
  const base = process.env.TEST_MONGODB_URI;
  if (!base) throw new Error('TEST_MONGODB_URI is not set; is tests/globalSetup.ts configured?');
  const url = new URL(base);
  url.pathname = `/test_${randomUUID().slice(0, 8)}`;
  process.env.MONGODB_URI = url.toString();
  await connectDatabase(url.toString());
  await import('../src/app'); // registers every model
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.createCollection().then(() => model.syncIndexes())),
  );
});

beforeEach(async () => {
  const { clearSettingsCache } = await import('../src/modules/org/settings.service');
  clearSettingsCache();
  await Promise.all(
    Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
  );
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDatabase();
});
