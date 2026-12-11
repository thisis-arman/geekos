/**
 * One-time import of existing data (DATA-05). Shows what would change; add --apply to write.
 *
 *   npm run import -w server -- path/to/import.json            (dry run)
 *   npm run import -w server -- path/to/import.json --apply
 *
 * The file format is described in docs/07-runbook.md ("Importing existing data").
 */
import { readFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/db';
import { env } from '../src/config/env';
import { importData, readImportFile } from '../src/modules/data/import.service';

const [filePath, flag] = process.argv.slice(2);
if (!filePath) {
  console.error('Usage: npm run import -w server -- file.json [--apply]');
  process.exit(1);
}
const { file, problems } = readImportFile(JSON.parse(readFileSync(filePath, 'utf8')));
if (!file) {
  console.error('The file has problems:\n' + problems.map((problem) => `  - ${problem}`).join('\n'));
  process.exit(1);
}
await connectDatabase(env().MONGODB_URI);
const report = await importData(file, flag === '--apply');
console.log(report.applied ? 'Imported.' : 'Dry run (nothing written). Add --apply to import.');
for (const section of ['departments', 'people', 'sites', 'tasks'] as const)
  console.log(`  ${section}: ${report.created[section]} new, ${report.skipped[section]} already there`);
if (report.problems.length)
  console.log('Problems:\n' + report.problems.map((problem) => `  - ${problem}`).join('\n'));
await mongoose.disconnect();
