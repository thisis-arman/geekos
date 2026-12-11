/**
 * Creates the first Owner on a new database (AUTH-05). Prints a temporary password once;
 * the Owner must change it and turn on two-step sign-in at first sign-in.
 *
 *   npm run create-owner -w server -- "Forkan Ramim" forkan@example.com
 */
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/db';
import { env } from '../src/config/env';
import { hashPassword } from '../src/modules/auth/passwords';
import { getSettings } from '../src/modules/org/settings.service';
import { User } from '../src/modules/people/user.model';

const [name, email] = process.argv.slice(2);
if (!name || !email) {
  console.error('Usage: npm run create-owner -w server -- "Full Name" email@example.com');
  process.exit(1);
}

await connectDatabase(env().MONGODB_URI);
if (await User.exists({ role: 'owner', status: 'active' })) {
  console.error('An active Owner already exists. Add people from the app instead.');
  process.exit(1);
}
const settings = await getSettings();
const temporaryPassword = randomBytes(9).toString('base64url');
await User.create({
  name,
  email: email.toLowerCase(),
  role: 'owner',
  timeZone: settings.defaultTimeZone,
  passwordHash: await hashPassword(temporaryPassword),
  mustChangePassword: true,
});
console.log(`Owner ${name} <${email}> created.`);
console.log(`Temporary password (shown once): ${temporaryPassword}`);
await mongoose.disconnect();
