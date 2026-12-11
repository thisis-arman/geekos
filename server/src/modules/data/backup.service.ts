/**
 * Backups and restore (DATA-01, DATA-02).
 *
 * A backup is one gzipped JSON file: `{ format: 'geekos-backup', version: 1, createdAt,
 * collections: { name: [documents] } }`, written as canonical Extended JSON so ObjectIds and
 * dates survive the round trip. Sessions, rate limits, job locks and the backups themselves are
 * left out: they are short-lived or would make the file contain itself.
 *
 * - Nightly: `npm run backup -w server` (GitHub Actions keeps the last 30 off-site).
 * - Owner download: Settings → Data → Download a backup.
 * - Restore: the Owner uploads a backup and types RESTORE. A copy of the current data is saved
 *   inside the app first, so a wrong restore can be undone.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { type BackupRecordView, type RestoreResult } from '@geekos/shared';
import mongoose, { model, Schema, Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { type Actor } from '../../types/actor';
import { recordActivity } from '../activity/activity.service';
import { clearSettingsCache } from '../org/settings.service';

const { EJSON } = mongoose.mongo.BSON;
const FORMAT = 'geekos-backup';
const BUCKET = 'backups';
/** Pre-restore copies kept inside the app. */
const KEEP_IN_APP = 3;
const SKIP = new Set([
  'sessions',
  'rateLimits',
  'jobLocks',
  'backupRecords',
  'digestRuns',
  `${BUCKET}.files`,
  `${BUCKET}.chunks`,
]);

type BackupKind = BackupRecordView['kind'];

interface BackupRecordDoc {
  _id: Types.ObjectId;
  kind: BackupKind;
  location: string;
  sizeBytes: number | null;
  status: 'done' | 'failed';
  fileId: Types.ObjectId | null;
  startedAt: Date;
  finishedAt: Date | null;
}
const backupRecordSchema = new Schema<BackupRecordDoc>({
  kind: { type: String, enum: ['nightly', 'manual', 'pre_restore'], required: true },
  location: { type: String, required: true },
  sizeBytes: { type: Number, default: null },
  status: { type: String, enum: ['done', 'failed'], required: true },
  fileId: { type: Schema.Types.ObjectId, default: null },
  startedAt: { type: Date, required: true },
  finishedAt: { type: Date, default: null },
});
backupRecordSchema.index({ startedAt: -1 });
export const BackupRecord = model<BackupRecordDoc>('BackupRecord', backupRecordSchema, 'backupRecords');

function database() {
  const db = mongoose.connection.db;
  if (!db) throw new Error('The database is not connected');
  return db;
}

function mustBeOwner(actor: Actor): void {
  if (actor.role !== 'owner') throw errors.forbidden('Only the Owner can download or restore backups.');
}

/** Every collection that belongs in a backup. */
async function backupCollections(): Promise<string[]> {
  const list = await database().listCollections({}, { nameOnly: true }).toArray();
  return list
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith('system.') && !SKIP.has(name))
    .sort();
}

/** The whole database as a gzipped backup file. */
export async function createBackupFile(): Promise<Buffer> {
  const collections: Record<string, unknown[]> = {};
  for (const name of await backupCollections())
    collections[name] = await database().collection(name).find({}).toArray();
  const json = EJSON.stringify(
    { format: FORMAT, version: 1, createdAt: new Date(), collections },
    { relaxed: false },
  );
  return gzipSync(json);
}

/** Notes a backup in the list the Owner sees. */
export async function recordBackup(
  kind: BackupKind,
  location: string,
  sizeBytes: number | null,
  fileId: Types.ObjectId | null = null,
  status: 'done' | 'failed' = 'done',
) {
  const now = new Date();
  return BackupRecord.create({ kind, location, sizeBytes, status, fileId, startedAt: now, finishedAt: now });
}

/** The Owner's download: a fresh backup, noted in the list. */
export async function downloadBackup(actor: Actor): Promise<{ file: Buffer; filename: string }> {
  mustBeOwner(actor);
  const file = await createBackupFile();
  await recordBackup('manual', 'downloaded by the Owner', file.length);
  await recordActivity({
    actorId: actor._id,
    action: 'download',
    entityType: 'backup',
    entityId: actor._id,
    summary: 'Downloaded a full backup',
  });
  return { file, filename: `geekos-backup-${new Date().toISOString().slice(0, 10)}.json.gz` };
}

export async function listBackups(actor: Actor): Promise<BackupRecordView[]> {
  mustBeOwner(actor);
  const rows = await BackupRecord.find({}).sort({ startedAt: -1 }).limit(60).lean();
  return rows.map((row) => ({
    id: row._id.toString(),
    kind: row.kind,
    location: row.location,
    sizeBytes: row.sizeBytes,
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    downloadable: row.fileId !== null,
  }));
}

function bucket() {
  return new mongoose.mongo.GridFSBucket(database(), { bucketName: BUCKET });
}

/** A pre-restore copy kept inside the app. */
export async function downloadStoredBackup(
  actor: Actor,
  id: string,
): Promise<{ file: Buffer; filename: string }> {
  mustBeOwner(actor);
  const record = Types.ObjectId.isValid(id) ? await BackupRecord.findById(id).lean() : null;
  if (!record?.fileId) throw errors.notFound('This backup');
  const chunks: Buffer[] = [];
  for await (const chunk of bucket().openDownloadStream(record.fileId)) chunks.push(chunk as Buffer);
  return {
    file: Buffer.concat(chunks),
    filename: `geekos-before-restore-${record.startedAt.toISOString().slice(0, 10)}.json.gz`,
  };
}

async function storeInApp(file: Buffer): Promise<Types.ObjectId> {
  const upload = bucket().openUploadStream(`pre-restore-${new Date().toISOString()}.json.gz`);
  await new Promise<void>((resolve, reject) =>
    upload
      .once('finish', () => resolve())
      .once('error', reject)
      .end(file),
  );
  // Keep only the newest few; older copies are deleted with their record.
  const old = await BackupRecord.find({ kind: 'pre_restore', fileId: { $ne: null } })
    .sort({ startedAt: -1 })
    .skip(KEEP_IN_APP - 1)
    .lean();
  for (const record of old) {
    if (record.fileId)
      await bucket()
        .delete(record.fileId)
        .catch(() => undefined);
    await BackupRecord.updateOne(
      { _id: record._id },
      { $set: { fileId: null, location: 'removed (older copy)' } },
    );
  }
  return upload.id as Types.ObjectId;
}

/** Reads and checks a backup file before anything is touched. */
function parseBackup(file: Buffer): Record<string, Record<string, unknown>[]> {
  let parsed: unknown;
  try {
    parsed = EJSON.parse(gunzipSync(file).toString('utf8'));
  } catch {
    throw errors.validation([
      { field: 'file', message: 'This is not a GeekOS backup file (could not read it).' },
    ]);
  }
  const body = parsed as { format?: unknown; version?: unknown; collections?: unknown };
  if (
    body.format !== FORMAT ||
    body.version !== 1 ||
    typeof body.collections !== 'object' ||
    body.collections === null
  )
    throw errors.validation([{ field: 'file', message: 'This is not a GeekOS backup file.' }]);
  const collections = body.collections as Record<string, unknown>;
  for (const [name, docs] of Object.entries(collections)) {
    if (!/^[A-Za-z][A-Za-z0-9_.]{0,63}$/.test(name) || !Array.isArray(docs))
      throw errors.validation([{ field: 'file', message: `The backup has a damaged collection (${name}).` }]);
  }
  if (!Array.isArray(collections.users) || collections.users.length === 0)
    throw errors.validation([
      { field: 'file', message: 'The backup has no people in it; refusing to restore it.' },
    ]);
  return collections as Record<string, Record<string, unknown>[]>;
}

/**
 * Replaces the data with the backup's. Saves a copy of the current data first. Collections the
 * backup does not mention are left alone; sessions are kept so the Owner stays signed in.
 */
export async function restoreBackup(
  actor: Actor,
  file: Buffer,
  confirmation: string,
): Promise<RestoreResult> {
  mustBeOwner(actor);
  if (confirmation !== 'RESTORE')
    throw errors.validation([{ field: 'confirm', message: 'Type RESTORE to confirm.' }]);
  const collections = parseBackup(file);

  const current = await createBackupFile();
  const fileId = await storeInApp(current);
  const saved = await recordBackup('pre_restore', 'kept in the app', current.length, fileId);

  let documents = 0;
  const names = Object.keys(collections).filter((name) => !SKIP.has(name) && !name.startsWith('system.'));
  for (const name of names) {
    const docs = collections[name] ?? [];
    const target = database().collection(name);
    await target.deleteMany({});
    for (let start = 0; start < docs.length; start += 1000)
      await target.insertMany(docs.slice(start, start + 1000), { ordered: false });
    documents += docs.length;
  }
  clearSettingsCache();
  await recordActivity({
    actorId: actor._id,
    action: 'restore',
    entityType: 'backup',
    entityId: saved._id,
    summary: `Restored a backup (${names.length} collections, ${documents} records)`,
  });
  return { collections: names.length, documents, preRestoreBackupId: saved._id.toString() };
}
