import { type ImportFile, type TrashItem } from '@geekos/shared';
import { type Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { importData, readImportFile } from '../src/modules/data/import.service';
import { purgeDeleted } from '../src/modules/data/trash.service';
import { Department } from '../src/modules/org/department.model';
import { Site } from '../src/modules/org/site.model';
import { User } from '../src/modules/people/user.model';
import { Task } from '../src/modules/tasks/task.model';
import { signedInAs } from './helpers';

const DAY_MS = 24 * 3600 * 1000;

async function departmentWithTask(ownerId: Types.ObjectId) {
  const seo = await Department.create({ name: 'SEO', code: 'SEO', color: '#000000' });
  const task = await Task.create({
    code: 'SEO-1',
    title: 'Old task',
    departmentId: seo._id,
    ownerId,
    createdById: ownerId,
  });
  return { seo, task };
}

describe('recycle bin and purge (DATA-04)', () => {
  it('lists deleted items for Owner/Admin, restores them, and purges after 30 days', async () => {
    const owner = await signedInAs({ role: 'owner' });
    const admin = await signedInAs({ role: 'admin' });
    const member = await signedInAs({ role: 'member' });
    const { task } = await departmentWithTask(owner.user._id);
    expect(
      (await owner.client.delete(`/tasks/${task._id.toString()}`, { confirm: 'DELETE' })).status,
    ).toBeLessThan(300);

    expect((await member.client.get('/data/trash')).status).toBe(403);
    const bin = (await admin.client.get('/data/trash')).body as TrashItem[];
    expect(bin).toEqual([
      expect.objectContaining({ kind: 'task', id: task._id.toString(), label: 'SEO-1 Old task' }),
    ]);

    expect((await admin.client.post(`/data/trash/task/${task._id.toString()}/restore`)).status).toBe(204);
    expect((await Task.findById(task._id).lean())?.deletedAt).toBeNull();
    expect((await admin.client.post(`/data/trash/task/${task._id.toString()}/restore`)).status).toBe(404);

    await Task.updateOne({ _id: task._id }, { $set: { deletedAt: new Date(Date.now() - 31 * DAY_MS) } });
    expect(await purgeDeleted()).toBe(1);
    expect(await Task.exists({ _id: task._id })).toBeNull();
  });
});

describe('backups and restore (DATA-01, DATA-02)', () => {
  it('downloads a backup and restores it after RESTORE, keeping a copy of the data it replaced', async () => {
    const owner = await signedInAs({ role: 'owner' });
    const admin = await signedInAs({ role: 'admin' });
    await departmentWithTask(owner.user._id);

    expect((await admin.client.get('/data/backups/download')).status).toBe(403);
    const download = await owner.client
      .get('/data/backups/download')
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(download.status).toBe(200);
    expect(download.headers['content-disposition']).toMatch(/geekos-backup-.*\.json\.gz/);
    const file = download.body as Buffer;

    // Things change after the backup...
    await Task.deleteMany({});
    await Department.create({ name: 'Ads', code: 'ADS', color: '#111111' });

    expect((await owner.client.upload('/data/backups/restore', file)).status).toBe(400);
    expect(
      (
        await owner.client.upload('/data/backups/restore', Buffer.from('nope'), {
          'X-Confirm-Restore': 'RESTORE',
        })
      ).status,
    ).toBe(400);
    const restored = await owner.client.upload('/data/backups/restore', file, {
      'X-Confirm-Restore': 'RESTORE',
    });
    expect(restored.status).toBe(200);

    // ...and the restore brings the backup's state back, with the Owner still signed in.
    expect(await Task.countDocuments({ title: 'Old task' })).toBe(1);
    expect(await Department.exists({ code: 'ADS' })).toBeNull();
    const list = (await owner.client.get('/data/backups')).body as {
      kind: string;
      downloadable: boolean;
      id: string;
    }[];
    const saved = list.find((row) => row.kind === 'pre_restore');
    expect(saved?.downloadable).toBe(true);
    expect((await owner.client.get(`/data/backups/${saved?.id ?? ''}/download`)).status).toBe(200);
    expect(list.some((row) => row.kind === 'manual')).toBe(true);
  });
});

describe('one-time import (DATA-05)', () => {
  const file: ImportFile = readImportFile({
    format: 'geekos-import',
    version: 1,
    departments: [{ code: 'vg', name: 'Video Geeks', color: '#ff0000' }],
    people: [{ name: 'Rina Akter', email: 'rina@example.test', departmentCode: 'VG' }],
    sites: [{ domain: 'https://homecore.test/', departmentCode: 'VG', ownerEmail: 'rina@example.test' }],
    tasks: [
      {
        title: 'Edit the launch reel',
        departmentCode: 'VG',
        ownerEmail: 'rina@example.test',
        dueDay: '2026-12-20',
      },
      { title: 'Old finished task', departmentCode: 'VG', ownerEmail: 'rina@example.test', done: true },
      { title: 'Orphan', departmentCode: 'XX', ownerEmail: 'nobody@example.test' },
    ],
  }).file as ImportFile;

  it('dry-runs, imports, and adds nothing on a second run', async () => {
    await signedInAs({ role: 'owner' });
    const dry = await importData(file, false);
    expect(dry.created).toEqual({ departments: 1, people: 1, sites: 1, tasks: 2 });
    expect(dry.problems).toHaveLength(2);
    expect(await Department.exists({ code: 'VG' })).toBeNull();

    const applied = await importData(file, true);
    expect(applied.created).toEqual(dry.created);
    const rina = await User.findOne({ email: 'rina@example.test' }).lean();
    expect(rina?.mustChangePassword).toBe(true);
    expect(await Site.exists({ domain: 'homecore.test', ownerId: rina?._id })).not.toBeNull();
    expect(await Task.findOne({ title: 'Old finished task' }).lean()).toMatchObject({
      status: 'done',
      code: expect.stringMatching(/^VG-/),
    });

    const again = await importData(file, true);
    expect(again.created).toEqual({ departments: 0, people: 0, sites: 0, tasks: 0 });
    expect(again.skipped).toEqual({ departments: 1, people: 1, sites: 1, tasks: 2 });
  });

  it('explains what is wrong with a bad file', () => {
    const { file: bad, problems } = readImportFile({
      format: 'geekos-import',
      version: 1,
      people: [{ name: 'X' }],
    });
    expect(bad).toBeNull();
    expect(problems.join(' ')).toMatch(/people\.0/);
  });
});
