/**
 * Runs a single-node MongoDB replica set for local development (transactions need a
 * replica set). Data is kept in <repo>/.data/mongo so it survives restarts.
 *
 *   npm run db:local     then use MONGODB_URI from server/.env.example
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const PORT = 27037;
const REPLICA_SET = 'geekos-rs';
const dataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.data/mongo');
mkdirSync(dataDir, { recursive: true });

const replSet = await MongoMemoryReplSet.create({
  replSet: { name: REPLICA_SET, count: 1, storageEngine: 'wiredTiger' },
  instanceOpts: [{ port: PORT, dbPath: dataDir }],
});

console.log(`MongoDB replica set running at mongodb://127.0.0.1:${PORT}/geekos?replicaSet=${REPLICA_SET}`);
console.log(`Data folder: ${dataDir}`);
console.log('Press Ctrl+C to stop.');

const stop = async () => {
  await replSet.stop({ doCleanup: false });
  process.exit(0);
};
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
