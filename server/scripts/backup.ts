/**
 * Nightly backup (DATA-01): writes one gzipped backup file and keeps the newest 30.
 * GitHub Actions runs it every night and keeps the files off-site (.github/workflows/backup.yml).
 *
 *   npm run backup -w server -- [folder]      (default: ../.data/backups)
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/db';
import { env } from '../src/config/env';
import { createBackupFile, recordBackup } from '../src/modules/data/backup.service';

const KEEP = 30;
const folder = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '../../.data/backups'));
mkdirSync(folder, { recursive: true });

await connectDatabase(env().MONGODB_URI);
try {
  const file = await createBackupFile();
  const name = `geekos-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`;
  writeFileSync(path.join(folder, name), file);
  await recordBackup('nightly', process.env.BACKUP_LOCATION ?? 'nightly backup file', file.length);
  const old = readdirSync(folder)
    .filter((entry) => /^geekos-backup-.*\.json\.gz$/.test(entry))
    .sort()
    .reverse()
    .slice(KEEP);
  for (const entry of old) rmSync(path.join(folder, entry));
  console.log(
    `Backup written: ${name} (${Math.round(file.length / 1024)} KB); ${old.length} old file(s) removed.`,
  );
} catch (error) {
  await recordBackup('nightly', 'failed', null, null, 'failed').catch(() => undefined);
  throw error;
} finally {
  await mongoose.disconnect();
}
