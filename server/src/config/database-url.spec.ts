import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { resolveDatabaseUrl } from './database-url.js';

// pg가 실제 연결 시 쓰는 파서로 확인한다.
const parse = (connectionString: string) => {
  const client = new pg.Client({ connectionString });
  return {
    user: client.user,
    password: client.password,
    host: client.host,
    port: client.port,
    database: client.database,
  };
};

const base = 'postgres://stale:old-password@db.example.amazonaws.com:5432/semochal';

describe('resolveDatabaseUrl', () => {
  it('returns DATABASE_URL unchanged when no credentials are injected', () => {
    expect(resolveDatabaseUrl(base, undefined, undefined)).toBe(base);
    expect(resolveDatabaseUrl(base, '', '')).toBe(base);
  });

  it('replaces the URL credentials with the injected ones', () => {
    const parsed = parse(resolveDatabaseUrl(base, 'semochal_admin', 'new-password'));
    expect(parsed.user).toBe('semochal_admin');
    expect(parsed.password).toBe('new-password');
    expect(parsed.host).toBe('db.example.amazonaws.com');
    expect(parsed.port).toBe(5432);
    expect(parsed.database).toBe('semochal');
  });

  it('round-trips passwords with URL-reserved characters', () => {
    const reservedChars = 'p%a:s@s/w#o?r&d!$^*()[]~';
    const parsed = parse(resolveDatabaseUrl(base, 'semochal_admin', reservedChars));
    expect(parsed.password).toBe(reservedChars);
    expect(parsed.host).toBe('db.example.amazonaws.com');
  });

  it.each([
    ['semochal_admin', undefined],
    [undefined, 'secret'],
  ])('throws when only one credential is set (%s, %s)', (username, password) => {
    expect(() => resolveDatabaseUrl(base, username, password)).toThrow(
      'DATABASE_USERNAME and DATABASE_PASSWORD must be set together',
    );
  });
});
