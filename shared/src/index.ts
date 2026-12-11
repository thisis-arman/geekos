/**
 * @geekos/shared: everything the server and the client must agree on.
 *
 * - constants: roles, statuses, error codes … (the vocabulary stored in the database)
 * - domain: pure business rules with no I/O (calendar days, durations, later task transitions)
 * - schemas: zod request schemas; the API validates with them and forms reuse them
 * - types: shapes of API responses
 */
export * from './constants';
export * from './domain';
export * from './schemas';
export * from './types';
