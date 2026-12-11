/** Site numbers and customer service (SITE-01–05, DAY-07). Feeds the client report and the wall. */
import { setClientNumbersSource, setWallCustomerServiceSource } from '../insight';
import { registerJob } from '../jobs';
import { csToday, monthNumbers, remindMissingSiteNumbers } from './sites.service';

registerJob('site-numbers-reminder', async () => ({ sent: await remindMissingSiteNumbers() }));
setClientNumbersSource(monthNumbers);
setWallCustomerServiceSource(csToday);

export { csLogRouter, siteNumbersRouter } from './sites.routes';
