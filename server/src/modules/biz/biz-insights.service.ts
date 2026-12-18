import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { and, between, count, eq, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { applications, bookmarks, challengeViews, challenges } from '../../db/schema.js';
import { effectiveApplicationCondition } from '../applications/effective-application.js';
import { weekOverWeek } from '../ads/ads.service.js';

const DAY_MS = 86_400_000;
const TREND_DAYS = 30;
/** 추이 기간 최대 길이(일). 일별 표·차트가 감당할 수 있는 1년. */
export const MAX_TREND_DAYS = 366;
const DEADLINE_DAYS = 7;
const TOP_LIMIT = 5;

/** timestamp(UTC 저장) → 'YYYY-MM-DD' (Asia/Seoul). 집계 경계를 서비스 기준 시간대로 맞춘다. */
type CreatedAt =
  typeof challengeViews.createdAt | typeof applications.createdAt | typeof bookmarks.createdAt;
const kstDay = (column: CreatedAt) =>
  sql<string>`to_char((${column} at time zone 'UTC') at time zone 'Asia/Seoul', 'YYYY-MM-DD')`;
const kstHour = (column: CreatedAt) =>
  sql<number>`extract(hour from (${column} at time zone 'UTC') at time zone 'Asia/Seoul')::int`;

/** 신청 상태 분포에 보여주는 상태(신청자 응답 화면의 카드와 같은 구분). */
export const APPLICATION_STATUSES = ['pending', 'reviewing', 'accepted', 'rejected'] as const;
const POSTING_TREND_LIMIT = 5;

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
export type TrendRange = { from: string; to: string };

function isRealDate(date: string) {
  const ms = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/**
 * 추이 기간을 확정한다(KST 날짜, 양 끝 포함). 비우면 오늘까지 최근 30일, 한쪽만 주면 그쪽 기준 30일.
 * 시작 > 종료, 존재하지 않는 날짜, 366일 초과는 400.
 */
export function resolveTrendRange(range: Partial<TrendRange>, now: Date): TrendRange {
  const today = seoulToday(now);
  const to = range.to ?? (range.from ? addDays(range.from, TREND_DAYS - 1) : today);
  const from = range.from ?? addDays(to, -(TREND_DAYS - 1));
  if (!isRealDate(from) || !isRealDate(to))
    throw new BadRequestException('올바른 날짜가 아닙니다.');
  if (from > to) throw new BadRequestException('시작일이 종료일보다 늦을 수 없습니다.');
  if (daysBetween(from, to) + 1 > MAX_TREND_DAYS)
    throw new BadRequestException(`기간은 최대 ${MAX_TREND_DAYS}일까지 조회할 수 있습니다.`);
  return { from, to };
}

/**
 * 기업 대시보드(`GET /biz/dashboard`)의 공고 성과 집계 — 기업이 가진 모든 공고 기준.
 * 조회(challenge_views)·신청(applications, 미결제 시도 제외)·북마크를 KST 일 단위로 모아
 * KPI·일별/월별 추이·전환 퍼널·공고별 TOP 5·마감 임박 목록을 만든다.
 */
@Injectable()
export class BizInsightsService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async forBusiness(businessId: string, now = new Date(), range: Partial<TrendRange> = {}) {
    const trendRange = resolveTrendRange(range, now);
    const viewDay = kstDay(challengeViews.createdAt);
    const applicationDay = kstDay(applications.createdAt);
    const bookmarkDay = kstDay(bookmarks.createdAt);
    const viewHour = kstHour(challengeViews.createdAt);
    const [postings, viewRows, applicationRows, bookmarkRows, hourRows] = await Promise.all([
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
        .select({ challengeId: bookmarks.challengeId, day: bookmarkDay, total: count() })
        .from(bookmarks)
        .innerJoin(challenges, eq(bookmarks.challengeId, challenges.id))
        .where(eq(challenges.businessId, businessId))
        .groupBy(bookmarks.challengeId, bookmarkDay),
      // 시간대별 조회는 일 단위 집계로 만들 수 없어 기간 안의 조회만 시간(KST)으로 따로 센다.
      this.db
        .select({ hour: viewHour, total: count() })
        .from(challengeViews)
        .innerJoin(challenges, eq(challengeViews.challengeId, challenges.id))
        .where(
          and(
            eq(challenges.businessId, businessId),
            between(viewDay, trendRange.from, trendRange.to),
          ),
        )
        .groupBy(viewHour),
    ]);
    return buildInsights({
      now,
      range: trendRange,
      postings,
      views: viewRows.map((row) => ({ ...row, total: Number(row.total) })),
      applications: applicationRows.map((row) => ({ ...row, total: Number(row.total) })),
      bookmarks: bookmarkRows.map((row) => ({ ...row, total: Number(row.total) })),
      viewHours: hourRows.map((row) => ({ hour: Number(row.hour), total: Number(row.total) })),
    });
  }
}

export function buildInsights(input: {
  now: Date;
  /** 일별 추이 기간. 생략하면 오늘까지 최근 30일. */
  range?: TrendRange;
  postings: { id: string; title: string; status: string; startDate: Date; endDate: Date }[];
  views: DayCount[];
  applications: (DayCount & { status: string })[];
  bookmarks: DayCount[];
  /** 추이 기간 안 조회의 KST 시(0~23)별 합계. */
  viewHours?: { hour: number; total: number }[];
}) {
  const { now, postings } = input;
  const today = seoulToday(now);
  const weekStart = addDays(today, -6);
  const prevWeekStart = addDays(today, -13);
  const { from: trendStart, to: trendEnd } = input.range ?? resolveTrendRange({}, now);

  const viewsByPosting = new Map<string, number>();
  const applicationsByPosting = new Map<string, number>();
  const bookmarksByPosting = new Map<string, number>();
  type Metrics = { views: number; applications: number; bookmarks: number };
  const empty = (): Metrics => ({ views: 0, applications: 0, bookmarks: 0 });
  const daily = new Map<string, Metrics>();
  const monthly = new Map<string, Metrics>();
  // 기간 안 공고별 일별 조회(공고별 추이 그래프용)
  const postingDaily = new Map<string, Map<string, number>>();
  const statusCounts = Object.fromEntries(APPLICATION_STATUSES.map((st) => [st, 0])) as Record<
    (typeof APPLICATION_STATUSES)[number],
    number
  >;
  const week = { views: 0, prevViews: 0, applications: 0, prevApplications: 0 };
  let pendingReview = 0;
  let accepted = 0;

  const inRange = (day: string) => day >= trendStart && day <= trendEnd;
  const bump = (day: string, key: keyof Metrics, total: number) => {
    if (inRange(day)) {
      const entry = daily.get(day) ?? empty();
      entry[key] += total;
      daily.set(day, entry);
    }
    const month = day.slice(0, 7);
    const entry = monthly.get(month) ?? empty();
    entry[key] += total;
    monthly.set(month, entry);
  };

  for (const row of input.views) {
    viewsByPosting.set(row.challengeId, (viewsByPosting.get(row.challengeId) ?? 0) + row.total);
    bump(row.day, 'views', row.total);
    if (inRange(row.day)) {
      const days = postingDaily.get(row.challengeId) ?? new Map<string, number>();
      days.set(row.day, (days.get(row.day) ?? 0) + row.total);
      postingDaily.set(row.challengeId, days);
    }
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
    if (row.status in statusCounts)
      statusCounts[row.status as keyof typeof statusCounts] += row.total;
  }
  for (const row of input.bookmarks) {
    bookmarksByPosting.set(
      row.challengeId,
      (bookmarksByPosting.get(row.challengeId) ?? 0) + row.total,
    );
    bump(row.day, 'bookmarks', row.total);
  }

  const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0);
  const nowMs = now.getTime();
  // 공고 관리의 '운영중' 분류와 같은 기준: 게시됐고 접수 기간 안(시작 ≤ 지금 ≤ 마감)인 공고.
  const live = postings.filter(
    (p) =>
      p.status === 'published' && p.startDate.getTime() <= nowMs && p.endDate.getTime() >= nowMs,
  );

  const months = [...monthly.keys()].sort();
  const monthlyTrend: ({ month: string; label: string } & Metrics)[] = [];
  for (let month = months[0]; month && month <= today.slice(0, 7); month = nextMonth(month)) {
    monthlyTrend.push({
      month,
      label: `${Number(month.slice(5))}월`,
      ...(monthly.get(month) ?? empty()),
    });
  }

  const trendDates = Array.from({ length: daysBetween(trendStart, trendEnd) + 1 }, (_, i) =>
    addDays(trendStart, i),
  );
  // 요일 분포는 월요일부터(0=월 … 6=일).
  const weekday = Array.from({ length: 7 }, () => 0);
  for (const date of trendDates) {
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    weekday[(dow + 6) % 7]! += daily.get(date)?.views ?? 0;
  }
  const hour = Array.from({ length: 24 }, () => 0);
  for (const row of input.viewHours ?? [])
    if (row.hour >= 0 && row.hour < 24) hour[row.hour]! += row.total;
  const titleOf = new Map(postings.map((p) => [p.id, p.title]));
  const postingTrend = [...postingDaily.entries()]
    .map(([id, days]) => ({ id, total: sum(days.values()), days }))
    .sort((a, b) => b.total - a.total)
    .slice(0, POSTING_TREND_LIMIT)
    .map(({ id, days }) => ({
      id,
      title: titleOf.get(id) ?? '',
      views: trendDates.map((date) => days.get(date) ?? 0),
    }));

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
      from: trendStart,
      to: trendEnd,
      daily: trendDates.map((date) => ({ date, ...(daily.get(date) ?? empty()) })),
      monthly: monthlyTrend,
    },
    postingTrend,
    breakdown: { weekday, hour, applicationStatus: statusCounts },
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
