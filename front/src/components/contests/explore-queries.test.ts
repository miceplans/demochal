import { describe, expect, it } from 'vitest';
import {
  exploreChallengeParams,
  initialExploreSort,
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
