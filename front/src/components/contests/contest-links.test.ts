import { describe, expect, it } from 'vitest';
import { contestHref, contestTeamsHref, isPublicNo } from './contest-links';

const id = '34855cf3-2883-4b72-89cf-b103e8eefe93';

describe('contest links', () => {
  it('uses the short public number when the API provides one', () => {
    expect(contestHref(id, 1024)).toBe('/contests/1024');
    expect(contestTeamsHref(id, 1024)).toBe('/contests/1024/teams');
  });

  it('falls back to the UUID when there is no public number yet', () => {
    expect(contestHref(id)).toBe(`/contests/${id}`);
    expect(contestTeamsHref(id)).toBe(`/contests/${id}/teams`);
  });

  it.each([
    ['1024', true],
    ['0', false],
    ['01', false],
    ['1234567890', false],
    ['12a', false],
    [id, false],
  ])('isPublicNo(%s) is %s', (value, expected) => {
    expect(isPublicNo(value)).toBe(expected);
  });
});
