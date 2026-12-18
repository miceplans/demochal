import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { applications, bookmarks, challengeViews, challenges } from '../../db/schema.js';
import { effectiveApplicationCondition } from '../applications/effective-application.js';
import { weekOverWeek } from '../ads/ads.service.js';

const DAY_MS = 86_400_000;
const TREND_DAYS = 30;
const DEADLINE_DAYS = 7;
const TOP_LIMIT = 5;

/** timestamp(UTC 저장) → 'YYYY-MM-DD' (Asia/Seoul). 집계 경계를 서비스 기준 시간대로 맞춘다. */
const kstDay = (column: typeof challengeViews.createdAt | typeof applications.createdAt) =>
  sql<string>`to_char((${column} at time zone 'UTC') at time zone 'Asia/Seoul', 'YYYY-MM-DD')`;

function seoulToday(now: Date) {
  return new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
}

function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function nextMonth(month: string) {
  const [year = 0, m = 1] = month.split('-').map(Number);
  return m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, '0')}`;
}

type DayCount = { challengeId: string; day: string; total: number };

/**
 * 기업 대시보드(`GET /biz/dashboard`)의 공고 성과 집계 — 기업이 가진 모든 공고 기준.
 * 조회(challenge_views)·신청(applications, 미결제 시도 제외)·북마크를 KST 일 단위로 모아
 * KPI·일별/월별 추이·전환 퍼널·공고별 TOP 5·마감 임박 목록을 만든다.
 */
@Injectable()
export class BizInsightsService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async forBusiness(businessId: string, now = new Date()) {
    const viewDay = kstDay(challengeViews.createdAt);
    const applicationDay = kstDay(applications.createdAt);
    const [postings, viewRows, applicationRows, bookmarkRows] = await Promise.all([
      this.db
        .select({
          id: challenges.id,
          title: challenges.title,
          status: challenges.status,
          startDate: challenges.startDate,
          endDate: challenges.endDate,
        })
        .from(challenges)
        .where(eq(challenges.businessId, businessId)),
      this.db
        .select({ challengeId: challengeViews.challengeId, day: viewDay, total: count() })
        .from(challengeViews)
        .innerJoin(challenges, eq(challengeViews.challengeId, challenges.id))
        .where(eq(challenges.businessId, businessId))
        .groupBy(challengeViews.challengeId, viewDay),
      this.db
        .select({
          challengeId: applications.challengeId,
          day: applicationDay,
          status: applications.status,
          total: count(),
        })
        .from(applications)
        .innerJoin(challenges, eq(applications.challengeId, challenges.id))
        .where(and(eq(challenges.businessId, businessId), effectiveApplicationCondition))
        .groupBy(applications.challengeId, applicationDay, applications.status),
      this.db
        .select({ challengeId: bookmarks.challengeId, total: count() })
        .from(bookmarks)
        .innerJoin(challenges, eq(bookmarks.challengeId, challenges.id))
        .where(eq(challenges.businessId, businessId))
        .groupBy(bookmarks.challengeId),
    ]);
    return buildInsights({
      now,
      postings,
      views: viewRows.map((row) => ({ ...row, total: Number(row.total) })),
      applications: applicationRows.map((row) => ({ ...row, total: Number(row.total) })),
      bookmarks: bookmarkRows.map((row) => ({ ...row, total: Number(row.total) })),
    });
  }
}

export function buildInsights(input: {
  now: Date;
  postings: { id: string; title: string; status: string; startDate: Date; endDate: Date }[];
  views: DayCount[];
  applications: (DayCount & { status: string })[];
  bookmarks: { challengeId: string; total: number }[];
}) {
  const { now, postings } = input;
  const today = seoulToday(now);
  const weekStart = addDays(today, -6);
  const prevWeekStart = addDays(today, -13);
  const trendStart = addDays(today, -(TREND_DAYS - 1));

  const viewsByPosting = new Map<string, number>();
  const applicationsByPosting = new Map<string, number>();
  const bookmarksByPosting = new Map(input.bookmarks.map((row) => [row.challengeId, row.total]));
  const daily = new Map<string, { views: number; applications: number }>();
  const monthly = new Map<string, { views: number; applications: number }>();
  const week = { views: 0, prevViews: 0, applications: 0, prevApplications: 0 };
  let pendingReview = 0;
  let accepted = 0;

  const bump = (day: string, key: 'views' | 'applications', total: number) => {
    if (day >= trendStart && day <= today) {
      const entry = daily.get(day) ?? { views: 0, applications: 0 };
      entry[key] += total;
      daily.set(day, entry);
    }
    const month = day.slice(0, 7);
    const entry = monthly.get(month) ?? { views: 0, applications: 0 };
    entry[key] += total;
    monthly.set(month, entry);
  };

  for (const row of input.views) {
    viewsByPosting.set(row.challengeId, (viewsByPosting.get(row.challengeId) ?? 0) + row.total);
    bump(row.day, 'views', row.total);
    if (row.day >= weekStart) week.views += row.total;
    else if (row.day >= prevWeekStart) week.prevViews += row.total;
  }
  for (const row of input.applications) {
    applicationsByPosting.set(
      row.challengeId,
      (applicationsByPosting.get(row.challengeId) ?? 0) + row.total,
    );
    bump(row.day, 'applications', row.total);
    if (row.day >= weekStart) week.applications += row.total;
    else if (row.day >= prevWeekStart) week.prevApplications += row.total;
    // pending = 접수 후 아직 기관이 검토를 시작하지 않은 신청(신청자 응답의 '검토 대기')
    if (row.status === 'pending') pendingReview += row.total;
    if (row.status === 'accepted') accepted += row.total;
  }

  const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0);
  const nowMs = now.getTime();
  // 공고 관리의 '운영중' 분류와 같은 기준: 게시됐고 접수 기간 안(시작 ≤ 지금 ≤ 마감)인 공고.
  const live = postings.filter(
    (p) =>
      p.status === 'published' && p.startDate.getTime() <= nowMs && p.endDate.getTime() >= nowMs,
  );

  const months = [...monthly.keys()].sort();
  const monthlyTrend: { month: string; label: string; views: number; applications: number }[] = [];
  for (let month = months[0]; month && month <= today.slice(0, 7); month = nextMonth(month)) {
    monthlyTrend.push({
      month,
      label: `${Number(month.slice(5))}월`,
      ...(monthly.get(month) ?? { views: 0, applications: 0 }),
    });
  }

  const summary = (p: (typeof postings)[number]) => ({
    id: p.id,
    title: p.title,
    endDate: p.endDate.toISOString(),
    views: viewsByPosting.get(p.id) ?? 0,
    applications: applicationsByPosting.get(p.id) ?? 0,
    bookmarks: bookmarksByPosting.get(p.id) ?? 0,
  });

  return {
    kpis: {
      activePostings: live.length,
      newApplications: {
        value: week.applications,
        deltaPercent: weekOverWeek(week.applications, week.prevApplications),
      },
      pendingReview,
      weeklyViews: { value: week.views, deltaPercent: weekOverWeek(week.views, week.prevViews) },
    },
    trend: {
      daily: Array.from({ length: TREND_DAYS }, (_, i) => {
        const date = addDays(trendStart, i);
        return { date, ...(daily.get(date) ?? { views: 0, applications: 0 }) };
      }),
      monthly: monthlyTrend,
    },
    funnel: {
      views: sum(viewsByPosting.values()),
      bookmarks: sum(bookmarksByPosting.values()),
      applications: sum(applicationsByPosting.values()),
      accepted,
    },
    topPostings: postings
      .map(summary)
      .sort((a, b) => b.views - a.views || b.applications - a.applications)
      .slice(0, TOP_LIMIT),
    deadlines: live
      .filter((p) => p.endDate.getTime() - nowMs <= DEADLINE_DAYS * DAY_MS)
      .sort((a, b) => a.endDate.getTime() - b.endDate.getTime())
      .slice(0, TOP_LIMIT)
      .map(summary),
  };
}
