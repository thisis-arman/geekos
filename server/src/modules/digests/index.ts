/** Digests module (PLUS-05): morning and weekly summary emails. */
import { registerJob } from '../jobs';
import { sendDigests } from './digests.service';

registerJob('email-digests', async () => ({ sent: await sendDigests() }));
