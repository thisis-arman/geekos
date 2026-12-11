/** Library module: SOPs, templates (with the recurring-task job) and notes. */
import { registerJob } from '../jobs';
import { addSearchSource } from '../search';
import { Note, Sop } from './library.models';
import { canWriteLibrary, materialiseDueTemplates } from './library.service';

registerJob('recurring-tasks', async () => ({ created: await materialiseDueTemplates() }));

addSearchSource(async (actor, pattern) => {
  const sops = await Sop.find(
    { deletedAt: null, ...(canWriteLibrary(actor) ? {} : { status: 'live' }), title: pattern },
    { title: 1, category: 1 },
  )
    .limit(6)
    .lean();
  return sops.map((sop) => ({
    kind: 'sop' as const,
    id: sop._id.toString(),
    title: sop.title,
    subtitle: `SOP · ${sop.category}`,
    link: `/library/sops/${sop._id.toString()}`,
  }));
});
addSearchSource(async (_actor, pattern) => {
  const notes = await Note.find(
    { deletedAt: null, $or: [{ title: pattern }, { body: pattern }] },
    { title: 1, kind: 1 },
  )
    .limit(6)
    .lean();
  return notes.map((note) => ({
    kind: 'note' as const,
    id: note._id.toString(),
    title: note.title,
    subtitle: `Note · ${note.kind}`,
    link: `/library?tab=notes&note=${note._id.toString()}`,
  }));
});

export { notesRouter, sopsRouter, templatesRouter } from './library.routes';
export { materialiseDueTemplates } from './library.service';
