import { describe, expect, it } from 'vitest';
import { passRateScore, rankByPassRate } from './pass-rate.js';

const at = (iso: string) => new Date(iso);

describe('passRateScore', () => {
  it('gives the full low-competition score when nobody has applied or bookmarked', () => {
    const score = passRateScore({ id: 'a', category: null, createdAt: at('2026-01-01') }, [], {
      applications: 0,
      bookmarks: 0,
    });
    expect(score).toBe(100);
  });

  it('lowers the score as applications and bookmarks grow', () => {
    const candidate = { id: 'a', category: null, createdAt: at('2026-01-01') };
    const quiet = passRateScore(candidate, [], { applications: 1, bookmarks: 0 });
    const crowded = passRateScore(candidate, [], { applications: 3, bookmarks: 2 });
    expect(crowded).toBe(50);
    expect(quiet).toBeGreaterThan(crowded);
  });

  it('adds 100 per matching interest', () => {
    const score = passRateScore(
      { id: 'a', category: 'AI/데이터', createdAt: at('2026-01-01') },
      ['데이터 · AI'],
      { applications: 0, bookmarks: 0 },
    );
    expect(score).toBe(200);
  });
});

describe('rankByPassRate', () => {
  it('puts interest-matching, less competitive challenges first', () => {
    const candidates = [
      { id: 'crowded-match', category: 'AI/데이터', createdAt: at('2026-01-03') },
      { id: 'quiet-other', category: '디자인', createdAt: at('2026-01-02') },
      { id: 'quiet-match', category: 'AI/데이터', createdAt: at('2026-01-01') },
    ];
    const competition = new Map([
      ['crowded-match', { applications: 40, bookmarks: 10 }],
      ['quiet-other', { applications: 0, bookmarks: 0 }],
      ['quiet-match', { applications: 1, bookmarks: 0 }],
    ]);
    const ranked = rankByPassRate(candidates, ['데이터 · AI'], competition);
    expect(ranked.map((c) => c.id)).toEqual(['quiet-match', 'crowded-match', 'quiet-other']);
  });

  it('breaks ties by newest first, then id', () => {
    const candidates = [
      { id: 'b', category: null, createdAt: at('2026-01-01') },
      { id: 'a', category: null, createdAt: at('2026-01-01') },
      { id: 'c', category: null, createdAt: at('2026-02-01') },
    ];
    expect(rankByPassRate(candidates, [], new Map()).map((c) => c.id)).toEqual(['c', 'a', 'b']);
  });
});
