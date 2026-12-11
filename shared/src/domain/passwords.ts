/**
 * Password rules (AUTH-03): at least 10 characters and not a commonly used password.
 * Shared so the form can explain the problem before the request is sent.
 */
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 200;

/** Lower-cased passwords that appear at the top of every leaked-password list. */
const COMMON_PASSWORDS = new Set([
  '1234567890',
  '0123456789',
  '12345678910',
  '1q2w3e4r5t',
  'qwertyuiop',
  'password12',
  'password123',
  'password1234',
  'passw0rd123',
  'iloveyou12',
  'qwerty1234',
  'qwerty12345',
  '1qaz2wsx3edc',
  'abcdefghij',
  'abc1234567',
  'abcd123456',
  'letmein123',
  'welcome123',
  'welcome1234',
  'admin12345',
  'administrator',
  'adminadmin',
  'changeme123',
  'football12',
  'baseball12',
  'superman12',
  'sunshine12',
  'princess12',
  'dragon1234',
  'monkey1234',
  'master1234',
  'trustno1234',
  'starwars12',
  'whatever12',
  'computer12',
  'internet12',
  'bangladesh',
  'bangladesh1',
  'bangladesh123',
  'dhaka12345',
  'dubai12345',
  'geekos1234',
  'adgeek1234',
  'adgeeks123',
  'password!1',
  'p@ssw0rd123',
  'qwertyuiop1',
  'asdfghjkl1',
  'zxcvbnm123',
  '1111111111',
  '0000000000',
  '9876543210',
  'aaaaaaaaaa',
  'iloveyou123',
  'loveyou123',
  'samsung123',
]);

/** Why the password is not acceptable, or null when it is fine. */
export function passwordProblem(
  password: string,
  context: { email?: string; name?: string } = {},
): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) return 'This password is too common. Choose another.';
  if (new Set(lower).size <= 2) return 'Use more than two different characters.';
  const emailName = context.email?.split('@')[0]?.toLowerCase();
  if (emailName && emailName.length >= 4 && lower.includes(emailName))
    return 'Do not use your email name in the password.';
  const firstName = context.name?.split(' ')[0]?.toLowerCase();
  if (firstName && firstName.length >= 4 && lower.includes(firstName))
    return 'Do not use your name in the password.';
  return null;
}
