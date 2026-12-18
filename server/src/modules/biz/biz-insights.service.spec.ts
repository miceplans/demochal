import { describe, expect, it } from 'vitest';
import { weekOverWeek } from '../ads/ads.service.js';
import { buildInsights } from './biz-insights.service.js';

// 2026-12-18 12:00 KST
const NOW = new Date('2026-12-18T03:00:00.000Z');
const posting = (
  id: string,
  overrides: Partial<{ status: string; startDate: Date; endDate: Date }> = {},
) => ({
  id,
  title: `공고 ${id}`,
  status: 'published',
  startDate: new Date('2026-10-01T00:00:00.000Z'),
  endDate: new Date('2027-01-31T00:00:00.000Z'),
  ...overrides,
});

describe('weekOverWeek', () => {
  it('returns null instead of +100% when there is no previous value', () => {
    expect(weekOverWeek(5, 0)).toBeNull();
    expect(weekOverWeek(0, 0)).toBe(0);
    expect(weekOverWeek(5, 10)).toBe(-50);
  });
});

describe('buildInsights', () => {
  it('aggregates KPIs, trend, funnel, top postings and deadlines in KST', () => {
    const result = buildInsights({
      now: NOW,
      postings: [
        posting('a'),
        posting('b', { endDate: new Date('2026-12-20T14:59:00.000Z') }),
        posting('c', { status: 'draft' }),
        posting('d', { endDate: new Date('2026-12-01T00:00:00.000Z') }),
        // 오픈 예정(시작 전) 공고는 운영 중·마감 임박에 넣지 않는다.
        posting('e', {
          startDate: new Date('2026-12-19T00:00:00.000Z'),
          endDate: new Date('2026-12-21T00:00:00.000Z'),
        }),
      ],
      views: [
        { challengeId: 'a', day: '2026-12-18', total: 4 },
        { challengeId: 'a', day: '2026-12-10', total: 2 },
        { challengeId: 'b', day: '2026-10-05', total: 9 },
      ],
      applications: [
        { challengeId: 'a', day: '2026-12-17', status: 'pending', total: 3 },
        { challengeId: 'b', day: '2026-12-01', status: 'accepted', total: 1 },
      ],
      bookmarks: [{ challengeId: 'a', total: 2 }],
    });

    expect(result.kpis).toEqual({
      activePostings: 2,
      newApplications: { value: 3, deltaPercent: null },
      pendingReview: 3,
      weeklyViews: { value: 4, deltaPercent: 100 },
    });
    expect(result.trend.daily).toHaveLength(30);
    expect(result.trend.daily.at(-1)).toEqual({ date: '2026-12-18', views: 4, applications: 0 });
    // 빈 달(11월)도 0으로 채운다.
    expect(result.trend.monthly.map((m) => [m.label, m.views, m.applications])).toEqual([
      ['10월', 9, 0],
      ['11월', 0, 0],
      ['12월', 6, 4],
    ]);
    expect(result.funnel).toEqual({ views: 15, bookmarks: 2, applications: 4, accepted: 1 });
    expect(result.topPostings.map((p) => [p.id, p.views])).toEqual(
      [
        ['b', 9],
        ['a', 6],
        ['c', 0],
        ['d', 0],
        ['e', 0],
      ].slice(0, 5),
    );
    expect(result.deadlines.map((p) => p.id)).toEqual(['b']);
  });
});
