/** Leads module (LEAD-01–06): pipelines, leads, website intake and follow-up reminders. */
import { registerJob } from '../jobs';
import { remindLeadFollowUps } from './leads.intake';

registerJob('lead-follow-ups', async () => ({ sent: await remindLeadFollowUps() }));

export { leadPipelinesRouter, leadsRouter } from './leads.routes';
