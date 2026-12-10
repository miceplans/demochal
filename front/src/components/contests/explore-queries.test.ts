import { describe, expect, it } from 'vitest';
import {
  exploreChallengeParams,
  EXPLORE_PAGE_SIZE,
  initialExploreChallengeParams,
  initialExploreSort,
  listPageHref,
  parsePageParam,
  PRIZE_MAX,
  PRIZE_MIN,
} from './explore-queries';

describe('initialExploreSort', () => {
  it('maps a ?sort= API value to its tab label', () => {
    expect(initialExploreSort('passRate')).toBe('합격확률');
    expect(initialExploreSort('popular')).toBe('인기');
  });

  it('falls back to the deadline tab for missing or unknown values', () => {
    expect(initialExploreSort()).toBe('마감임박');
    expect(initialExploreSort('hot')).toBe('마감임박');
  });
});

describe('exploreChallengeParams sort', () => {
  const base = {
    page: 1,
    query: '',
    categories: [],
    targets: [],
    organizers: [],
    prize: [PRIZE_MIN, PRIZE_MAX] as [number, number],
    includeClosed: false,
  };

  it.each([
    ['마감임박', 'deadline'],
    ['최신', 'latest'],
    ['인기', 'popular'],
    ['합격확률', 'passRate'],
  ])('sends %s as sort=%s', (label, value) => {
    expect(exploreChallengeParams({ ...base, sort: label }).sort).toBe(value);
  });
});

describe('explore challenge page size', () => {
  it('uses 32 items for both initial server prefetch and client pagination queries', () => {
    expect(EXPLORE_PAGE_SIZE).toBe(32);
    expect(initialExploreChallengeParams().limit).toBe(32);
    expect(
      exploreChallengeParams({
        page: 2,
        query: '',
        categories: [],
        targets: [],
        organizers: [],
        prize: [PRIZE_MIN, PRIZE_MAX],
        includeClosed: false,
        sort: '마감임박',
      }).limit,
    ).toBe(32);
  });
});

describe('page URLs', () => {
  it.each([
    ['2', 2],
    [undefined, 1],
    ['0', 1],
    ['-1', 1],
    ['abc', 1],
    ['99999', 1],
    [['2', '3'], 1],
  ])('parses ?page=%s as %s', (value, expected) => {
    expect(parsePageParam(value)).toBe(expected);
  });

  it('keeps page 1 on the canonical URL without a query', () => {
    expect(listPageHref('/explore', 1)).toBe('/explore');
    expect(listPageHref('/explore', 3)).toBe('/explore?page=3');
  });
});
