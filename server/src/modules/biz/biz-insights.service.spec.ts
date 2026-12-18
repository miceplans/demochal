import { describe, expect, it } from 'vitest';
import { weekOverWeek } from '../ads/ads.service.js';
import { buildInsights, resolveTrendRange } from './biz-insights.service.js';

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
      bookmarks: [{ challengeId: 'a', day: '2026-12-18', total: 2 }],
      viewHours: [
        { hour: 9, total: 4 },
        { hour: 21, total: 2 },
      ],
    });

    expect(result.kpis).toEqual({
      activePostings: 2,
      newApplications: { value: 3, deltaPercent: null },
      pendingReview: 3,
      weeklyViews: { value: 4, deltaPercent: 100 },
    });
    expect(result.trend.daily).toHaveLength(30);
    expect(result.trend.daily.at(-1)).toEqual({
      date: '2026-12-18',
      views: 4,
      applications: 0,
      bookmarks: 2,
    });
    // 빈 달(11월)도 0으로 채운다.
    expect(result.trend.monthly.map((m) => [m.label, m.views, m.applications])).toEqual([
      ['10월', 9, 0],
      ['11월', 0, 0],
      ['12월', 6, 4],
    ]);
    expect(result.funnel).toEqual({ views: 15, bookmarks: 2, applications: 4, accepted: 1 });
    expect(result.topPostings.map((p) => [p.id, p.views])).toEqual([
      ['b', 9],
      ['a', 6],
      ['c', 0],
      ['d', 0],
      ['e', 0],
    ]);
    expect(result.deadlines.map((p) => p.id)).toEqual(['b']);
    // 공고별 추이는 기간(최근 30일) 안 조회만 — b의 10월 조회는 빠진다.
    expect(result.postingTrend.map((p) => [p.id, p.views.reduce((x, y) => x + y, 0)])).toEqual([
      ['a', 6],
    ]);
    expect(result.postingTrend[0]?.views).toHaveLength(30);
    // 12/18 금(4), 12/10 목(3) — 월요일부터 센다.
    expect(result.breakdown.weekday).toEqual([0, 0, 0, 2, 4, 0, 0]);
    expect(result.breakdown.hour[9]).toBe(4);
    expect(result.breakdown.hour[21]).toBe(2);
    expect(result.breakdown.hour).toHaveLength(24);
    expect(result.breakdown.applicationStatus).toEqual({
      pending: 3,
      reviewing: 0,
      accepted: 1,
      rejected: 0,
    });
  });
});

describe('resolveTrendRange', () => {
  it('defaults to the last 30 KST days and fills one missing end', () => {
    expect(resolveTrendRange({}, NOW)).toEqual({ from: '2026-11-19', to: '2026-12-18' });
    expect(resolveTrendRange({ from: '2026-12-01' }, NOW)).toEqual({
      from: '2026-12-01',
      to: '2026-12-30',
    });
    expect(resolveTrendRange({ to: '2026-06-30' }, NOW)).toEqual({
      from: '2026-06-01',
      to: '2026-06-30',
    });
  });

  it('rejects reversed, impossible or over-366-day ranges', () => {
    expect(() => resolveTrendRange({ from: '2026-12-10', to: '2026-12-01' }, NOW)).toThrow(
      '시작일',
    );
    expect(() => resolveTrendRange({ from: '2026-02-30', to: '2026-03-01' }, NOW)).toThrow(
      '올바른 날짜',
    );
    expect(() => resolveTrendRange({ from: '2025-01-01', to: '2026-01-02' }, NOW)).toThrow('366');
    expect(resolveTrendRange({ from: '2025-01-01', to: '2026-01-01' }, NOW)).toEqual({
      from: '2025-01-01',
      to: '2026-01-01',
    });
  });
});

describe('buildInsights trend range', () => {
  it('returns one row per day of the chosen range, zero-filled', () => {
    const result = buildInsights({
      now: NOW,
      range: { from: '2026-12-01', to: '2026-12-05' },
      postings: [posting('a')],
      views: [
        { challengeId: 'a', day: '2026-11-30', total: 7 },
        { challengeId: 'a', day: '2026-12-02', total: 3 },
        { challengeId: 'a', day: '2026-12-05', total: 1 },
      ],
      applications: [{ challengeId: 'a', day: '2026-12-02', status: 'pending', total: 2 }],
      bookmarks: [],
    });
    expect(result.trend.from).toBe('2026-12-01');
    expect(result.trend.to).toBe('2026-12-05');
    expect(result.trend.daily).toEqual([
      { date: '2026-12-01', views: 0, applications: 0, bookmarks: 0 },
      { date: '2026-12-02', views: 3, applications: 2, bookmarks: 0 },
      { date: '2026-12-03', views: 0, applications: 0, bookmarks: 0 },
      { date: '2026-12-04', views: 0, applications: 0, bookmarks: 0 },
      { date: '2026-12-05', views: 1, applications: 0, bookmarks: 0 },
    ]);
    // 기간 밖 조회도 누적 TOP·퍼널에는 그대로 들어간다.
    expect(result.funnel.views).toBe(11);
  });
});
