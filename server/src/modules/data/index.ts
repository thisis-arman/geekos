/** Data module (DATA-01–05): recycle bin, nightly purge, backups, restore and the one-time import. */
import { registerJob } from '../jobs';
import { purgeDeleted } from './trash.service';

registerJob('purge-deleted', async () => ({ removed: await purgeDeleted() }));

export { dataRouter } from './data.routes';
