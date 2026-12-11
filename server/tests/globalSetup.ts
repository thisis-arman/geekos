/**
 * Starts one in-memory MongoDB replica set for the whole test run. Each test file then
 * uses its own database on it (see setup.ts), so files never see each other's data.
 */
import { MongoMemoryReplSet } from 'mongodb-memory-server';

let replSet: MongoMemoryReplSet | undefined;

export async function setup(): Promise<void> {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  process.env.TEST_MONGODB_URI = replSet.getUri();
}

export async function teardown(): Promise<void> {
  await replSet?.stop();
}
