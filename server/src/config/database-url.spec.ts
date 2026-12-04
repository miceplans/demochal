import { describe, expect, it } from 'vitest';
import { resolveDatabaseUrl } from './database-url.js';

describe('resolveDatabaseUrl', () => {
  const base = 'postgres://app:stale@db.example.amazonaws.com:5432/semochal';

  it('keeps the URL as is when no password override is given', () => {
    expect(resolveDatabaseUrl(base)).toBe(base);
    expect(resolveDatabaseUrl(base, '')).toBe(base);
  });

  it('replaces the embedded password with the override', () => {
    expect(resolveDatabaseUrl(base, 'fresh')).toBe(
      'postgres://app:fresh@db.example.amazonaws.com:5432/semochal',
    );
  });

  it('adds a password to a URL without one', () => {
    expect(resolveDatabaseUrl('postgres://app@db.example.amazonaws.com:5432/semochal', 'p')).toBe(
      'postgres://app:p@db.example.amazonaws.com:5432/semochal',
    );
  });

  it('percent-encodes reserved characters so the URL stays parseable', () => {
    const reserved = 'a:b@c/d?e#f%g';
    const resolved = new URL(resolveDatabaseUrl(base, reserved));
    expect(decodeURIComponent(resolved.password)).toBe(reserved);
    expect(resolved.hostname).toBe('db.example.amazonaws.com');
    expect(resolved.pathname).toBe('/semochal');
  });
});
