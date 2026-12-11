import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env';

describe('parseEnv', () => {
  it('fills in defaults', () => {
    const config = parseEnv({ MONGODB_URI: 'mongodb://localhost:27017/geekos' });
    expect(config).toMatchObject({ NODE_ENV: 'development', PORT: 4200, LOG_LEVEL: 'info' });
  });

  it('stops with a clear message when the database address is missing or wrong', () => {
    expect(() => parseEnv({})).toThrow(/MONGODB_URI/);
    expect(() => parseEnv({ MONGODB_URI: 'http://example.com' })).toThrow(/mongodb:\/\//);
  });

  it('prefers API_PORT over PORT', () => {
    const config = parseEnv({ MONGODB_URI: 'mongodb://localhost/geekos', PORT: '5200', API_PORT: '4200' });
    expect(config.PORT).toBe(4200);
  });
});
