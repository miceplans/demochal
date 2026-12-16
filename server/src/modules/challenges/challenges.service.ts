import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gte,
  gt,
  ilike,
  inArray,
  lt,
  lte,
  ne,
  not,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from 'drizzle-orm';
import { normalizeApplicationForm } from './application-form.js';
import { sanitizeDescription } from './rich-text.js';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import {
  applications,
  bookmarks,
  businesses,
  challengeViews,
  challenges,
  teams,
  users,
} from '../../db/schema.js';
import type { ChallengeAttachment } from '../../db/schema.js';
import type { ChallengeAttachmentDto } from './dto/challenge-attachment.dto.js';
import type { CreateChallengeDto } from './dto/create-challenge.dto.js';
import type { UpdateChallengeDto } from './dto/update-challenge.dto.js';
import type { UpdateChallengeStatusDto } from './dto/update-challenge-status.dto.js';
import { AdminSettingsService } from '../admin/admin-settings.service.js';
import { effectiveApplicationCondition } from '../applications/effective-application.js';
import {
  CHALLENGE_THEMES,
  expandCategoryAliases,
  type ChallengeTopic,
} from './challenge-themes.js';
import { interestsMatch, surveyInterests } from './interest-matching.js';
import { rankByPassRate, type CompetitionCounts } from './pass-rate.js';
import { resolveFeePayment } from './challenge-fee-payment.js';
import { FilesService } from '../files/files.service.js';

// draft -> published -> closed; no other transition is valid.
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  draft: ['published'],
  published: ['closed'],
};

const CHALLENGE_SORTS = ['latest', 'deadline', 'popular', 'passRate'] as const;
const PUBLIC_CHALLENGE_STATUSES = ['published', 'closed'];

// 공개 카드 목록이 조회하는 컬럼. 상세·신청 화면에서만 쓰는 무거운 본문(description은 공고당 수 KB)과
// 신청폼·첨부·납부 계좌·문의처는 뺀다 — 목록 응답이 홈·탐색의 서버 HTML에 그대로 실린다.
const {
  description: _description,
  applicationForm: _applicationForm,
  attachments: _attachments,
  feeBankName: _feeBankName,
  feeAccountNumber: _feeAccountNumber,
  feeAccountHolder: _feeAccountHolder,
  feePaymentUrl: _feePaymentUrl,
  inquiryContact: _inquiryContact,
  ...cardColumns
} = getTableColumns(challenges);
type ChallengeSort = (typeof CHALLENGE_SORTS)[number];

export interface ListChallengesOptions {
  cursor?: string;
  limit: number;
  q?: string;
  /** 콤마로 구분한 복수 값(예: `IT/SW,디자인`) — 챌린지에 저장된 분야 중 하나라도 일치하면 포함. */
  category?: string;
  /** 홈 카테고리 테마(challenge-themes.ts 키) — 분야 또는 제목 키워드가 맞는 챌린지. */
  theme?: string;
  /** 테마의 세부 주제(challenge-themes.ts topics 키, 예: `과학`) — theme과 함께만 쓴다. */
  topic?: string;
  /** 콤마 구분 대상 목록 — 하나라도 겹치는 챌린지를 반환(배열 overlap). */
  targets?: string;
  /** 콤마 구분 주최기관 유형 목록 — 정확 일치(OR). */
  organizerType?: string;
  /** 총상금(만원) 하한/상한 — 상금이 없는(null) 챌린지는 범위 지정 시 제외된다. */
  prizeMin?: number;
  prizeMax?: number;
  includeClosed?: boolean;
  /** 공고 본문(description)을 함께 내린다(RSS 피드용). 기본은 응답이 커지지 않게 뺀다. */
  includeDescription?: boolean;
  sort?: string;
  /** 1부터 시작하는 페이지 번호 — 지정하면 커서 대신 offset 방식으로 조회하고 `total`을 함께 반환한다. */
  page?: number;
  /** sort=passRate에서 관심사 매칭에 쓰는 로그인 사용자 — 없으면 경쟁률만으로 정렬한다. */
  userId?: string;
}

const splitList = (value?: string) =>
  (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

// category는 '대외활동,IT/SW'처럼 여러 분야를 콤마로 담으므로 분야 단위로 나눠 겹침을 본다.
const storedCategories = sql`regexp_split_to_array(${challenges.category}, '[[:space:]]*,[[:space:]]*')`;
const textArray = (values: string[]) =>
  sql`ARRAY[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )}]::text[]`;
const hasAnyCategory = (categories: string[]) =>
  sql`${storedCategories} && ${textArray(categories)}`;

// 인기순 점수: 조회수 + 좋아요(북마크) 수.
const popularityScore = sql<number>`(${challenges.viewCount} + (select count(*)::int from ${bookmarks} where ${bookmarks.challengeId} = ${challenges.id}))`;

type ParsedCursor =
  | { kind: 'latest'; createdAt: Date; id: string | null }
  | { kind: 'deadline'; endDate: Date; id: string | null }
  | { kind: 'popular'; score: number; id: string | null };

/** 행사 기간은 시작·종료를 함께 두거나(둘 다 null이면 미정) 함께 비운다. */
function resolveEventPeriod(start?: string | null, end?: string | null) {
  if (Boolean(start) !== Boolean(end)) {
    throw new BadRequestException('행사 기간은 시작일과 종료일을 함께 입력해 주세요.');
  }
  const eventStartDate = start ? new Date(start) : null;
  const eventEndDate = end ? new Date(end) : null;
  if (eventStartDate && eventEndDate && eventEndDate.getTime() < eventStartDate.getTime()) {
    throw new BadRequestException('행사 종료일은 시작일 이후여야 합니다.');
  }
  return { eventStartDate, eventEndDate };
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// Exposure boost for challenges recruiting through the in-service (seMOchall)
// application form, as advertised on the biz posting form. Chosen so a boosted
// challenge outranks the popularity cap (50 + 3*20 = 110) and a single interest
// match (100), but not a double interest match (200).
const SEMO_FORM_BOOST = 150;

const splitChallengeCategories = (category: string | null): string[] =>
  (category ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

/** 외부 링크 모집 공고에는 지원 링크가 반드시 있어야 한다(생성·수정 공통). */
function assertRecruitUrl(recruitMethod: string, recruitUrl: string | null | undefined) {
  if (recruitMethod === 'external' && !recruitUrl) {
    throw new BadRequestException('외부 지원 링크 URL을 입력해야 합니다.');
  }
}

@Injectable()
export class ChallengesService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly adminSettingsService: AdminSettingsService,
    private readonly filesService: FilesService,
  ) {}

  /**
   * 공개 챌린지 목록. 기본 where는 항상 draft를 제외한다(공개 리스트 유출 방지) —
   * draft 목록이 필요한 관리자 경로는 admin 모듈에서 별도 처리한다.
   * 정렬별 키셋 페이지네이션: 커서는 `${정렬컬럼값}|${id}` 복합 형태이고, latest는
   * 구버전 단일 createdAt ISO 커서도 계속 받는다.
   */
  async list(options: ListChallengesOptions) {
    const {
      cursor,
      limit,
      q,
      category,
      theme,
      topic,
      targets,
      organizerType,
      prizeMin,
      prizeMax,
      includeClosed = true,
      includeDescription = false,
      sort: requestedSort,
      page,
      userId,
    } = options;
    const sort: ChallengeSort = requestedSort ? this.parseSort(requestedSort) : 'latest';

    const conditions = [
      inArray(challenges.status, PUBLIC_CHALLENGE_STATUSES),
      eq(challenges.visibility, 'public'),
    ];
    // 마감일이 지난 공고는 status가 아직 published여도 종료로 취급한다(자동 마감 배치가 없다).
    if (!includeClosed) {
      conditions.push(ne(challenges.status, 'closed'), gt(challenges.endDate, new Date()));
    }
    const categoryList = splitList(category);
    if (categoryList.length) conditions.push(hasAnyCategory(expandCategoryAliases(categoryList)));
    if (topic && !theme) throw new BadRequestException('topic requires theme');
    if (theme) conditions.push(this.themeCondition(theme, topic));
    const targetList = splitList(targets);
    if (targetList.length) {
      const targetArray = sql`ARRAY[${sql.join(
        targetList.map((t) => sql`${t}`),
        sql`, `,
      )}]::text[]`;
      conditions.push(sql`${challenges.targets} && ${targetArray}`);
    }
    const organizerTypeList = splitList(organizerType);
    if (organizerTypeList.length) {
      conditions.push(inArray(challenges.organizerType, organizerTypeList));
    }
    if (prizeMin !== undefined) conditions.push(gte(challenges.prizeAmount, prizeMin));
    if (prizeMax !== undefined) conditions.push(lte(challenges.prizeAmount, prizeMax));
    if (q) {
      conditions.push(or(ilike(challenges.title, `%${q}%`), ilike(challenges.category, `%${q}%`))!);
    }
    if (sort === 'passRate') {
      if (cursor) throw new BadRequestException('sort=passRate does not support cursor; use page');
      return this.listByPassRate(and(...conditions), limit, page ?? 1, userId, includeDescription);
    }
    if (page !== undefined) {
      const where = and(...conditions);
      const [rows, totalRows] = await Promise.all([
        this.db
          .select(cardColumns)
          .from(challenges)
          .where(where)
          .orderBy(...this.orderBy(sort))
          .limit(limit)
          .offset((page - 1) * limit),
        this.db.select({ value: count() }).from(challenges).where(where),
      ]);
      return {
        items: await this.withCardStats(rows, includeDescription),
        nextCursor: null,
        total: Number(totalRows[0]?.value ?? 0),
      };
    }
    if (cursor) conditions.push(this.keysetCondition(this.parseCursor(sort, cursor)));

    const rows = await this.db
      .select(cardColumns)
      .from(challenges)
      .where(and(...conditions))
      .orderBy(...this.orderBy(sort))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = await this.withCardStats(rows.slice(0, limit), includeDescription);
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? this.encodeCursor(sort, last) : null;
    return { items, nextCursor };
  }

  /**
   * 합격확률순: 관심사 일치 + 낮은 경쟁률(접수된 신청 + 북마크) 점수로 정렬한다(pass-rate.ts).
   * 관심사 매칭을 앱에서 계산하므로 필터 조건을 만족하는 공고 전부(카드 컬럼만)를 순위 매긴 뒤 page로 자른다.
   * 후보 수를 자르면 목록 total이 실제 공고 수보다 적게 나온다. 공고가 수천 건 이상으로 늘면
   * TODO: 경쟁 수·점수를 SQL로 계산해 LIMIT/OFFSET을 DB로 내린다(https://orm.drizzle.team/docs/select#limit--offset).
   */
  private async listByPassRate(
    where: SQL | undefined,
    limit: number,
    page: number,
    userId?: string,
    includeDescription = false,
  ) {
    const [candidates, interests] = await Promise.all([
      this.db
        .select(cardColumns)
        .from(challenges)
        .where(where)
        .orderBy(desc(challenges.createdAt), desc(challenges.id)),
      userId ? this.userInterests(userId) : Promise.resolve([]),
    ]);
    if (candidates.length === 0) return { items: [], nextCursor: null, total: 0 };

    const candidateIds = candidates.map((challenge) => challenge.id);
    // 경쟁 수 집계는 id 목록 대신 같은 필터의 서브쿼리로 거른다 — 후보 수가 늘어도
    // PostgreSQL 바인드 파라미터 한도(65535)에 걸리지 않는다.
    const inCandidates = (column: AnyColumn) =>
      where
        ? sql`${column} in (select ${challenges.id} from ${challenges} where ${where})`
        : undefined;
    const [applicationRows, bookmarkRows] = await Promise.all([
      this.db
        .select({ challengeId: applications.challengeId, total: count() })
        .from(applications)
        .where(and(inCandidates(applications.challengeId), effectiveApplicationCondition))
        .groupBy(applications.challengeId),
      this.db
        .select({ challengeId: bookmarks.challengeId, total: count() })
        .from(bookmarks)
        .where(inCandidates(bookmarks.challengeId))
        .groupBy(bookmarks.challengeId),
    ]);
    const competition = new Map<string, CompetitionCounts>(
      candidateIds.map((id) => [id, { applications: 0, bookmarks: 0 }]),
    );
    for (const row of applicationRows) {
      const entry = competition.get(row.challengeId);
      if (entry) entry.applications = Number(row.total);
    }
    for (const row of bookmarkRows) {
      const entry = competition.get(row.challengeId);
      if (entry) entry.bookmarks = Number(row.total);
    }

    const ranked = rankByPassRate(candidates, interests, competition);
    const items = ranked.slice((page - 1) * limit, page * limit);
    return {
      items: await this.withCardStats(items, includeDescription),
      nextCursor: null,
      total: ranked.length,
    };
  }

  /** 저장 관심사 + 온보딩 설문 관심사(추천과 같은 병합 규칙). */
  private async userInterests(userId: string): Promise<string[]> {
    const [user] = await this.db
      .select({ interests: users.interests, onboardingSurvey: users.onboardingSurvey })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return [...new Set([...(user?.interests ?? []), ...surveyInterests(user?.onboardingSurvey)])];
  }

  /** 공개 목록 카드 응답: 포스터 URL + 팀 모집 수 + 하트(북마크) 수. */
  private async withCardStats<
    T extends { id: string; posterFileId: string | null; thumbnailFileId: string | null },
  >(items: T[], includeDescription = false) {
    const cards = await this.withBookmarkCounts(
      await this.withTeamCounts(await this.withPosterUrls(items)),
    );
    return includeDescription ? this.withDescriptions(cards) : cards;
  }

  /** includeDescription 요청일 때만 공고 본문을 따로 조회해 붙인다. */
  private async withDescriptions<T extends { id: string }>(
    items: T[],
  ): Promise<(T & { description?: string })[]> {
    if (items.length === 0) return items;
    const rows = await this.db
      .select({ id: challenges.id, description: challenges.description })
      .from(challenges)
      .where(
        inArray(
          challenges.id,
          items.map((item) => item.id),
        ),
      );
    const descriptions = new Map(rows.map((row) => [row.id, row.description]));
    return items.map((item) => ({ ...item, description: descriptions.get(item.id) }));
  }

  /** 카드·상세의 하트 수: 챌린지별 북마크 수를 한 번의 집계로 붙인다. */
  private async withBookmarkCounts<T extends { id: string }>(items: T[]) {
    if (items.length === 0) return items.map((item) => ({ ...item, bookmarkCount: 0 }));
    const rows = await this.db
      .select({ challengeId: bookmarks.challengeId, total: count() })
      .from(bookmarks)
      .where(
        inArray(
          bookmarks.challengeId,
          items.map((item) => item.id),
        ),
      )
      .groupBy(bookmarks.challengeId);
    const counts = new Map(rows.map((row) => [row.challengeId, Number(row.total)]));
    return items.map((item) => ({ ...item, bookmarkCount: counts.get(item.id) ?? 0 }));
  }

  /** 카드의 '팀 모집 N건' 배지용: 페이지의 챌린지별 모집 중 팀 수를 한 번의 집계로 붙인다. */
  private async withTeamCounts<T extends { id: string }>(items: T[]) {
    if (items.length === 0) return items.map((item) => ({ ...item, teamCount: 0 }));
    const rows = await this.db
      .select({ challengeId: teams.challengeId, total: count() })
      .from(teams)
      .where(
        and(
          inArray(
            teams.challengeId,
            items.map((item) => item.id),
          ),
          eq(teams.status, 'recruiting'),
        ),
      )
      .groupBy(teams.challengeId);
    const counts = new Map(rows.map((row) => [row.challengeId, Number(row.total)]));
    return items.map((item) => ({ ...item, teamCount: counts.get(item.id) ?? 0 }));
  }

  /** 카드 목록 응답에 포스터·썸네일 공개 URL을 붙인다(한 번의 조회로 일괄 해석). */
  private async withPosterUrls<
    T extends { posterFileId: string | null; thumbnailFileId: string | null },
  >(items: T[]) {
    const posterUrls = await this.filesService.resolvePublicUrls(
      items.map((item) => item.posterFileId),
    );
    const thumbnailUrls = await this.filesService.resolvePublicUrls(
      items.map((item) => item.thumbnailFileId),
    );
    return items.map((item) => ({
      ...item,
      posterUrl: item.posterFileId ? (posterUrls.get(item.posterFileId) ?? null) : null,
      thumbnailUrl: item.thumbnailFileId ? (thumbnailUrls.get(item.thumbnailFileId) ?? null) : null,
    }));
  }

  private themeCondition(key: string, topicKey?: string): SQL {
    const theme = Object.hasOwn(CHALLENGE_THEMES, key) ? CHALLENGE_THEMES[key] : undefined;
    if (!theme) {
      throw new BadRequestException(
        `theme must be one of: ${Object.keys(CHALLENGE_THEMES).join(', ')}`,
      );
    }
    const titleHasAny = (keywords: string[]) =>
      keywords.map((keyword) => ilike(challenges.title, `%${keyword}%`));
    const byCategory =
      theme.strict && theme.categories.length
        ? and(
            hasAnyCategory(theme.categories),
            or(
              sql`${storedCategories} <@ ${textArray([...theme.categories, ...theme.strict.companions])}`,
              ...titleHasAny(theme.strict.titleKeywords),
            ),
          )
        : theme.categories.length
          ? hasAnyCategory(theme.categories)
          : undefined;
    const inTheme = or(byCategory, ...titleHasAny(theme.titleKeywords))!;
    if (!topicKey) return inTheme;

    const topics = theme.topics ?? {};
    const topic = Object.hasOwn(topics, topicKey) ? topics[topicKey] : undefined;
    if (!topic) {
      throw new BadRequestException(
        `topic must be one of: ${Object.keys(topics).join(', ') || '(none)'}`,
      );
    }
    // 분야가 비어 있으면(null) NOT이 null이 돼 공고가 빠지므로 false로 바꿔 비교한다.
    const inTopic = ({ categories, titleKeywords }: ChallengeTopic) =>
      or(
        categories.length ? sql`coalesce(${hasAnyCategory(categories)}, false)` : undefined,
        ...titleHasAny(titleKeywords),
      )!;
    const matched = inTopic(topic);
    if (topic.onlyMatched) return and(inTheme, matched)!;
    const unmatchedByAll = not(or(...Object.values(topics).map(inTopic))!);
    return and(inTheme, or(matched, unmatchedByAll))!;
  }

  private parseSort(sort: string): ChallengeSort {
    if ((CHALLENGE_SORTS as readonly string[]).includes(sort)) return sort as ChallengeSort;
    throw new BadRequestException(`sort must be one of: ${CHALLENGE_SORTS.join(', ')}`);
  }

  private orderBy(sort: ChallengeSort) {
    // id를 항상 2차 정렬키로 둬 동일 정렬값 행 사이에서도 결정적이게 한다.
    if (sort === 'deadline') return [asc(challenges.endDate), asc(challenges.id)];
    if (sort === 'popular') return [desc(popularityScore), desc(challenges.id)];
    return [desc(challenges.createdAt), desc(challenges.id)];
  }

  private parseCursor(sort: ChallengeSort, cursor: string): ParsedCursor {
    const separator = cursor.indexOf('|');
    if (separator === -1) {
      // 단일값 커서는 latest(createdAt ISO) 전용 레거시 형식이다.
      if (sort !== 'latest') {
        throw new BadRequestException(
          `cursor for sort=${sort} must be a compound "value|id" cursor`,
        );
      }
      const createdAt = new Date(cursor);
      if (Number.isNaN(createdAt.getTime())) {
        throw new BadRequestException('cursor must be a valid ISO 8601 timestamp or "value|id"');
      }
      return { kind: 'latest', createdAt, id: null };
    }
    const rawValue = cursor.slice(0, separator);
    const id = cursor.slice(separator + 1);
    if (!id) throw new BadRequestException('cursor id part must not be empty');
    if (sort === 'popular') {
      const score = Number(rawValue);
      if (!Number.isFinite(score)) {
        throw new BadRequestException('popular cursor value must be a number');
      }
      return { kind: 'popular', score, id };
    }
    const date = new Date(rawValue);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('cursor value part must be a valid ISO 8601 timestamp');
    }
    return sort === 'deadline'
      ? { kind: 'deadline', endDate: date, id }
      : { kind: 'latest', createdAt: date, id };
  }

  private keysetCondition(parsed: ParsedCursor) {
    if (parsed.kind === 'popular') {
      const score = sql.param(parsed.score);
      return parsed.id
        ? (or(
            lt(popularityScore, score),
            and(eq(popularityScore, score), lt(challenges.id, parsed.id)),
          ) as SQL)
        : lt(popularityScore, score);
    }
    const column = parsed.kind === 'deadline' ? challenges.endDate : challenges.createdAt;
    if (parsed.kind === 'deadline') {
      // 마감 임박 순(오름차순): 커서보다 뒤에 오는 (endDate, id) 튜플만.
      return parsed.id
        ? (or(
            gt(column, parsed.endDate),
            and(eq(column, parsed.endDate), gt(challenges.id, parsed.id)),
          ) as SQL)
        : gt(column, parsed.endDate);
    }
    return parsed.id
      ? (or(
          lt(column, parsed.createdAt),
          and(eq(column, parsed.createdAt), lt(challenges.id, parsed.id)),
        ) as SQL)
      : lt(column, parsed.createdAt);
  }

  private encodeCursor(
    sort: ChallengeSort,
    row: { id: string; createdAt: Date; endDate: Date; viewCount: number; bookmarkCount: number },
  ) {
    if (sort === 'deadline') return `${row.endDate.toISOString()}|${row.id}`;
    if (sort === 'popular') return `${row.viewCount + row.bookmarkCount}|${row.id}`;
    return `${row.createdAt.toISOString()}|${row.id}`;
  }

  private async getPublicOrThrow(id: string) {
    const [challenge] = await this.db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, id),
          inArray(challenges.status, PUBLIC_CHALLENGE_STATUSES),
          eq(challenges.visibility, 'public'),
        ),
      )
      .limit(1);
    if (!challenge) throw new NotFoundException('챌린지를 찾을 수 없습니다.');
    return challenge;
  }

  /**
   * 상세 화면 진입 1회를 조회로 기록한다(POST /challenges/{id}/views). 조회 이력(통계용)과
   * 카드에 노출하는 누적 조회수(view_count, 인기순 점수에 합산)를 한 트랜잭션에서 함께 올린다.
   * GET 상세는 SSR 메타데이터·캐시 재조회로도 불려 조회수가 부풀므로 여기서만 센다.
   */
  async recordView(id: string, userId?: string) {
    const challenge = await this.getPublicOrThrow(id);
    return this.db.transaction(async (tx) => {
      await tx.insert(challengeViews).values({ challengeId: id, userId: userId ?? null });
      const [updated] = await tx
        .update(challenges)
        .set({ viewCount: sql`${challenges.viewCount} + 1` })
        .where(eq(challenges.id, id))
        .returning({ viewCount: challenges.viewCount });
      return { viewCount: updated?.viewCount ?? challenge.viewCount + 1 };
    });
  }

  /** 공개 주소의 순번으로 조회한다. 초안·비공개 공고는 findById가 404로 막는다. */
  async findByPublicNo(publicNo: number) {
    const [row] = await this.db
      .select({ id: challenges.id })
      .from(challenges)
      .where(eq(challenges.publicNo, publicNo))
      .limit(1);
    if (!row) throw new NotFoundException('챌린지를 찾을 수 없습니다.');
    return this.findById(row.id);
  }

  async findById(id: string) {
    const challenge = await this.getPublicOrThrow(id);
    // 포스터 공개 URL은 서버가 함께 내린다 — 클라이언트가 파일 API를 직접 호출하면 업로더 소유권 검사에 막힌다.
    const posterUrl = await this.filesService.resolvePublicUrl(challenge.posterFileId);
    const thumbnailUrl = await this.filesService.resolvePublicUrl(challenge.thumbnailFileId);
    // 상세 화면의 주최 단체명 — businesses.name이 비어 있으면(OCR/프로필 미입력) 필드를 생략한다.
    const [business] = await this.db
      .select({ name: businesses.name })
      .from(businesses)
      .where(eq(businesses.id, challenge.businessId))
      .limit(1);
    const [bookmarkRow] = await this.db
      .select({ value: count() })
      .from(bookmarks)
      .where(eq(bookmarks.challengeId, id));
    return {
      ...challenge,
      bookmarkCount: Number(bookmarkRow?.value ?? 0),
      posterUrl,
      thumbnailUrl,
      organizer: business?.name ?? undefined,
    };
  }

  /**
   * 첨부파일 목록을 검증해 저장 형태로 만든다. 이미 저장돼 있던 파일은 그대로 두고,
   * 새로 붙는 파일만 업로더 본인의 ready private 파일인지 확인한다(남의 파일 첨부 방지).
   */
  private async resolveAttachments(
    items: ChallengeAttachmentDto[],
    userId: string,
    existing: ChallengeAttachment[],
  ): Promise<ChallengeAttachment[]> {
    const known = new Set(existing.map((item) => item.fileId));
    const result: ChallengeAttachment[] = [];
    for (const item of items) {
      if (result.some((entry) => entry.fileId === item.fileId)) continue;
      if (!known.has(item.fileId))
        await this.filesService.assertOwnedReadyPrivate(item.fileId, userId);
      result.push({ fileId: item.fileId, name: item.name, size: item.size });
    }
    return result;
  }

  /** 공개 공고의 첨부파일을 내려받는 5분짜리 presigned URL. 비공개 버킷은 이 경로로만 연다. */
  async getAttachmentDownloadUrl(id: string, fileId: string) {
    const challenge = await this.getPublicOrThrow(id);
    const attachment = challenge.attachments.find((item) => item.fileId === fileId);
    if (!attachment) throw new NotFoundException('첨부파일을 찾을 수 없습니다.');
    const url = await this.filesService.getDownloadUrl(fileId, attachment.name);
    return { url };
  }

  async stats(id: string) {
    await this.getPublicOrThrow(id);
    const [views] = await this.db
      .select({ count: count() })
      .from(challengeViews)
      .where(eq(challengeViews.challengeId, id));
    return { views: Number(views?.count ?? 0) };
  }

  /** Drafts are visible only to the business account that owns them. */
  async findMineById(id: string, ownerUserId: string) {
    const [row] = await this.db
      .select({ challenge: challenges })
      .from(challenges)
      .innerJoin(businesses, eq(businesses.id, challenges.businessId))
      .where(and(eq(challenges.id, id), eq(businesses.ownerUserId, ownerUserId)))
      .limit(1);
    if (!row) throw new NotFoundException('챌린지를 찾을 수 없습니다.');
    const posterUrl = await this.filesService.resolvePublicUrl(row.challenge.posterFileId);
    const thumbnailUrl = await this.filesService.resolvePublicUrl(row.challenge.thumbnailFileId);
    return { ...row.challenge, posterUrl, thumbnailUrl };
  }

  async getStatsForOwner(id: string, ownerUserId: string) {
    await this.findMineById(id, ownerUserId);
    return this.getStatsForExistingChallenge(id);
  }

  private async getStatsForExistingChallenge(id: string) {
    const sevenDaysAgo = new Date(Date.now() - SEVEN_DAYS_MS);

    const [clicks, bookmarkStats, applicantDistribution, monthlyExposure] = await Promise.all([
      this.statWithDelta(challengeViews, eq(challengeViews.challengeId, id), sevenDaysAgo),
      this.statWithDelta(bookmarks, eq(bookmarks.challengeId, id), sevenDaysAgo),
      this.getApplicantDistribution(id),
      this.getMonthlyViewCounts(id),
    ]);

    return {
      clicks,
      bookmarks: bookmarkStats,
      exposure: clicks,
      applicantDistribution,
      monthlyExposure,
    };
  }

  async create(dto: CreateChallengeDto, ownerUserId: string) {
    const [business] = await this.db
      .select({ id: businesses.id })
      .from(businesses)
      .where(and(eq(businesses.id, dto.businessId), eq(businesses.ownerUserId, ownerUserId)))
      .limit(1);
    if (!business) throw new NotFoundException('기업 정보를 찾을 수 없거나 조회 권한이 없습니다.');
    if (dto.posterFileId) await this.filesService.assertReadyPublic(dto.posterFileId);
    if (dto.thumbnailFileId) await this.filesService.assertReadyPublic(dto.thumbnailFileId);
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (endDate.getTime() < startDate.getTime()) {
      throw new BadRequestException('접수 종료 시각은 시작 시각 이후여야 합니다.');
    }
    const { eventStartDate, eventEndDate } = resolveEventPeriod(
      dto.eventStartDate,
      dto.eventEndDate,
    );
    const attachments = await this.resolveAttachments(dto.attachments ?? [], ownerUserId, []);

    const recruitMethod = dto.recruitMethod ?? 'external';
    assertRecruitUrl(recruitMethod, dto.recruitUrl);
    const feePayment = resolveFeePayment(dto.price, dto);

    // 자동 게시가 꺼져 있으면 소유자가 published를 요청해도 draft로 저장하고
    // 관리자 승인(POST /admin/challenges/{id}/publish) 뒤에 게시한다.
    const autoPublish = await this.adminSettingsService.isEnabled('contestAutoPublish');
    const requestedStatus = dto.status ?? (autoPublish ? 'published' : 'draft');
    const status = requestedStatus === 'published' && !autoPublish ? 'draft' : requestedStatus;

    const [challenge] = await this.db
      .insert(challenges)
      .values({
        businessId: dto.businessId,
        title: dto.title,
        description: sanitizeDescription(dto.description),
        price: dto.price,
        ...feePayment,
        startDate,
        endDate,
        eventStartDate,
        eventEndDate,
        host: dto.host.trim(),
        supervisor: dto.supervisor?.trim() || null,
        sponsor: dto.sponsor?.trim() || null,
        supporter: dto.supporter?.trim() || null,
        targetOther: dto.targets?.includes('기타') ? dto.targetOther?.trim() || null : null,
        attachments,
        category: dto.category,
        targets: dto.targets,
        organizerType: dto.organizerType,
        prizeAmount: dto.prizeAmount,
        posterFileId: dto.posterFileId,
        thumbnailFileId: dto.thumbnailFileId,
        recruitMethod,
        recruitUrl: recruitMethod === 'external' ? dto.recruitUrl : null,
        summary: dto.summary,
        hashtags: dto.hashtags ?? [],
        topics: dto.topics ?? [],
        inquiryContact: dto.inquiryContact,
        homepageUrl: dto.homepageUrl ?? null,
        visibility: dto.visibility ?? 'public',
        status,
        publishedAt: status === 'published' ? new Date() : null,
      })
      .returning();
    return challenge;
  }

  /**
   * 공고 내용 부분 수정. 소유 비즈니스 또는 admin만 가능하며, 권한이 없으면 존재 여부를
   * 노출하지 않도록 404로 응답한다(updateStatus와 동일).
   * 신청자가 있어도 참가비·정원을 포함해 수정할 수 있다(별도 제한 없음).
   */
  async update(id: string, dto: UpdateChallengeDto, user: { id: string; role: string }) {
    const ownership =
      user.role === 'admin'
        ? eq(challenges.id, id)
        : and(eq(challenges.id, id), eq(businesses.ownerUserId, user.id));
    const [current] = await this.db
      .select({
        startDate: challenges.startDate,
        endDate: challenges.endDate,
        eventStartDate: challenges.eventStartDate,
        eventEndDate: challenges.eventEndDate,
        attachments: challenges.attachments,
        targets: challenges.targets,
        recruitMethod: challenges.recruitMethod,
        recruitUrl: challenges.recruitUrl,
        posterFileId: challenges.posterFileId,
        price: challenges.price,
        feePaymentMethod: challenges.feePaymentMethod,
        feeBankName: challenges.feeBankName,
        feeAccountNumber: challenges.feeAccountNumber,
        feeAccountHolder: challenges.feeAccountHolder,
        feePaymentUrl: challenges.feePaymentUrl,
      })
      .from(challenges)
      .innerJoin(businesses, eq(businesses.id, challenges.businessId))
      .where(ownership)
      .limit(1);
    if (!current) throw new NotFoundException('챌린지를 찾을 수 없습니다.');
    // null은 포스터 제거라 검증에서 제외 — 존재하고 public+ready인 파일만 참조할 수 있다.
    if (dto.posterFileId) await this.filesService.assertReadyPublic(dto.posterFileId);
    if (dto.thumbnailFileId) await this.filesService.assertReadyPublic(dto.thumbnailFileId);

    const startDate = dto.startDate ? new Date(dto.startDate) : current.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : current.endDate;
    if (endDate.getTime() < startDate.getTime()) {
      throw new BadRequestException('접수 종료 시각은 시작 시각 이후여야 합니다.');
    }
    const eventPeriod =
      dto.eventStartDate !== undefined || dto.eventEndDate !== undefined
        ? resolveEventPeriod(
            dto.eventStartDate === undefined
              ? current.eventStartDate?.toISOString()
              : dto.eventStartDate,
            dto.eventEndDate === undefined ? current.eventEndDate?.toISOString() : dto.eventEndDate,
          )
        : null;
    const attachments =
      dto.attachments !== undefined
        ? await this.resolveAttachments(dto.attachments, user.id, current.attachments)
        : undefined;

    // 참가비나 납부 정보 중 하나라도 바뀌면, 빠진 칸은 현재 값으로 채워 납부 정보 전체를 다시 맞춘다.
    const feeKeys = [
      'feePaymentMethod',
      'feeBankName',
      'feeAccountNumber',
      'feeAccountHolder',
      'feePaymentUrl',
    ] as const;
    const feePayment =
      dto.price !== undefined || feeKeys.some((key) => dto[key] !== undefined)
        ? resolveFeePayment(
            dto.price ?? current.price,
            Object.fromEntries(
              feeKeys.map((key) => [key, dto[key] === undefined ? current[key] : dto[key]]),
            ),
          )
        : undefined;

    const recruitMethod = dto.recruitMethod ?? current.recruitMethod;
    // 모집방법을 보내지 않은 수정은 링크가 없는 과거 외부 공고도 막지 않는다.
    if (dto.recruitMethod !== undefined) {
      assertRecruitUrl(recruitMethod, dto.recruitUrl ?? current.recruitUrl);
    }

    const patch = {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: sanitizeDescription(dto.description) }),
      ...(dto.price !== undefined && { price: dto.price }),
      ...feePayment,
      ...(dto.startDate !== undefined && { startDate }),
      ...(dto.endDate !== undefined && { endDate }),
      ...eventPeriod,
      ...(dto.host !== undefined && { host: dto.host.trim() }),
      ...(dto.supervisor !== undefined && { supervisor: dto.supervisor?.trim() || null }),
      ...(dto.sponsor !== undefined && { sponsor: dto.sponsor?.trim() || null }),
      ...(dto.supporter !== undefined && { supporter: dto.supporter?.trim() || null }),
      ...((dto.targetOther !== undefined || dto.targets !== undefined) && {
        targetOther: (dto.targets ?? current.targets ?? []).includes('기타')
          ? dto.targetOther?.trim() || null
          : null,
      }),
      ...(attachments && { attachments }),
      ...(dto.category !== undefined && { category: dto.category }),
      ...(dto.recruitMethod !== undefined && { recruitMethod: dto.recruitMethod }),
      ...(dto.recruitUrl !== undefined &&
        recruitMethod === 'external' && { recruitUrl: dto.recruitUrl }),
      // 세모챌 신청폼 공고에는 외부 링크를 남기지 않는다.
      ...(dto.recruitMethod === 'seMOchall' && current.recruitUrl && { recruitUrl: null }),
      ...(dto.targets !== undefined && { targets: dto.targets }),
      ...(dto.organizerType !== undefined && { organizerType: dto.organizerType }),
      ...(dto.prizeAmount !== undefined && { prizeAmount: dto.prizeAmount }),
      ...(dto.posterFileId !== undefined && { posterFileId: dto.posterFileId }),
      ...(dto.thumbnailFileId !== undefined && { thumbnailFileId: dto.thumbnailFileId }),
      // 썸네일은 포스터에서 파생된 파일이라 포스터 제거와 함께 비운다.
      ...(dto.posterFileId === null && { thumbnailFileId: null }),
      // 포스터만 교체하면 이전 포스터에서 잘라낸 썸네일이 어긋나므로 새 썸네일이 없을 때 비운다.
      ...(dto.posterFileId &&
        dto.posterFileId !== current.posterFileId &&
        dto.thumbnailFileId === undefined && { thumbnailFileId: null }),
      ...(dto.applicationForm !== undefined && {
        applicationForm: normalizeApplicationForm(dto.applicationForm),
      }),
      ...(dto.summary !== undefined && { summary: dto.summary }),
      ...(dto.hashtags !== undefined && { hashtags: dto.hashtags ?? [] }),
      ...(dto.topics !== undefined && { topics: dto.topics ?? [] }),
      ...(dto.inquiryContact !== undefined && { inquiryContact: dto.inquiryContact }),
      ...(dto.homepageUrl !== undefined && { homepageUrl: dto.homepageUrl?.trim() || null }),
      ...(dto.visibility !== undefined && { visibility: dto.visibility }),
    };
    if (Object.keys(patch).length === 0) throw new BadRequestException('수정할 항목이 없습니다.');

    const [updated] = await this.db
      .update(challenges)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(challenges.id, id))
      .returning();
    return updated;
  }

  async updateStatus(id: string, dto: UpdateChallengeStatusDto, ownerUserId: string) {
    const [challenge] = await this.db
      .select({ id: challenges.id, status: challenges.status, businessId: challenges.businessId })
      .from(challenges)
      .innerJoin(businesses, eq(businesses.id, challenges.businessId))
      .where(and(eq(challenges.id, id), eq(businesses.ownerUserId, ownerUserId)))
      .limit(1);
    if (!challenge) throw new NotFoundException('챌린지를 찾을 수 없습니다.');

    // 자동 게시가 꺼져 있으면 draft → published는 관리자 승인으로만 가능하다.
    if (
      challenge.status === 'draft' &&
      dto.status === 'published' &&
      !(await this.adminSettingsService.isEnabled('contestAutoPublish'))
    ) {
      throw new ForbiddenException('관리자 승인 후 게시됩니다. 검수 요청이 접수되었습니다.');
    }

    const allowed = ALLOWED_TRANSITIONS[challenge.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new ConflictException(
        `${challenge.status} 상태의 챌린지를 ${dto.status}(으)로 변경할 수 없습니다.`,
      );
    }

    const [updated] = await this.db
      .update(challenges)
      .set({
        status: dto.status,
        updatedAt: new Date(),
        ...(dto.status === 'published' ? { publishedAt: new Date() } : {}),
      })
      .where(eq(challenges.id, id))
      .returning();
    return updated;
  }

  async getStats(id: string) {
    await this.getPublicOrThrow(id);
    return this.getStatsForExistingChallenge(id);
  }

  async listSimilar(id: string) {
    const challenge = await this.getPublicOrThrow(id);
    // 마감된 공고(closed 또는 마감일 경과)는 유사 챌린지에서 제외한다.
    const now = new Date();

    const byCategory = challenge.category
      ? await this.db
          .select(cardColumns)
          .from(challenges)
          .where(
            and(
              eq(challenges.category, challenge.category),
              ne(challenges.id, id),
              eq(challenges.status, 'published'),
              gt(challenges.endDate, now),
              eq(challenges.visibility, 'public'),
            ),
          )
          .orderBy(desc(challenges.createdAt))
          .limit(3)
      : [];
    if (byCategory.length >= 3)
      return this.withBookmarkCounts(await this.withPosterUrls(byCategory));

    const excludeIds = new Set([id, ...byCategory.map((c) => c.id)]);
    const fallback = await this.db
      .select(cardColumns)
      .from(challenges)
      .where(
        and(
          ne(challenges.id, id),
          eq(challenges.status, 'published'),
          gt(challenges.endDate, now),
          eq(challenges.visibility, 'public'),
        ),
      )
      .orderBy(desc(challenges.createdAt))
      .limit(3 + excludeIds.size);

    const backfill = fallback.filter((c) => !excludeIds.has(c.id)).slice(0, 3 - byCategory.length);
    return this.withBookmarkCounts(await this.withPosterUrls([...byCategory, ...backfill]));
  }

  /**
   * 최근 본 공모전: 로그인 상태로 상세에 들어갈 때 남긴 조회 이력(challenge_views.user_id)을
   * 공모전별 마지막 조회 시각 내림차순으로 돌려준다. 비공개·삭제된 공고는 빼고, 마감된 공고는 그대로 둔다.
   */
  async listRecentlyViewed(userId: string, requestedLimit?: number) {
    const limit = Math.max(1, Math.min(40, Number.isFinite(requestedLimit) ? requestedLimit! : 20));
    const lastViewedAt = sql<Date>`max(${challengeViews.createdAt})`;
    const viewed = await this.db
      .select({ challengeId: challengeViews.challengeId, lastViewedAt })
      .from(challengeViews)
      .innerJoin(challenges, eq(challenges.id, challengeViews.challengeId))
      .where(
        and(
          eq(challengeViews.userId, userId),
          inArray(challenges.status, PUBLIC_CHALLENGE_STATUSES),
          eq(challenges.visibility, 'public'),
        ),
      )
      .groupBy(challengeViews.challengeId)
      .orderBy(desc(lastViewedAt))
      .limit(limit);
    if (viewed.length === 0) return { items: [] };
    const rows = await this.db
      .select(cardColumns)
      .from(challenges)
      .where(
        inArray(
          challenges.id,
          viewed.map((row) => row.challengeId),
        ),
      );
    const byId = new Map(rows.map((row) => [row.id, row]));
    const ordered = viewed.flatMap((row) => {
      const challenge = byId.get(row.challengeId);
      return challenge ? [challenge] : [];
    });
    return { items: await this.withBookmarkCounts(await this.withPosterUrls(ordered)) };
  }

  async listRecommended(userId: string, requestedLimit?: number) {
    const limit = Math.max(1, Math.min(20, Number.isFinite(requestedLimit) ? requestedLimit! : 6));
    const [user] = await this.db
      .select({ interests: users.interests, onboardingSurvey: users.onboardingSurvey })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const onboardedInterests = surveyInterests(user?.onboardingSurvey);
    const interests = [...new Set([...(user?.interests ?? []), ...onboardedInterests])];
    const now = new Date();
    // Low-volume assumption: score only the 200 newest eligible candidates. Revisit with SQL scoring
    // and an index when the published catalogue grows beyond this bounded window.
    const candidates = await this.db
      .select(cardColumns)
      .from(challenges)
      .where(
        and(
          eq(challenges.status, 'published'),
          eq(challenges.visibility, 'public'),
          gt(challenges.endDate, now),
        ),
      )
      .orderBy(desc(challenges.createdAt))
      .limit(200);

    if (candidates.length === 0) return { items: [] };

    const candidateIds = candidates.map((challenge) => challenge.id);
    const [viewRows, bookmarkRows] = await Promise.all([
      this.db
        .select({ challengeId: challengeViews.challengeId, total: count() })
        .from(challengeViews)
        .where(inArray(challengeViews.challengeId, candidateIds))
        .groupBy(challengeViews.challengeId),
      this.db
        .select({ challengeId: bookmarks.challengeId, total: count() })
        .from(bookmarks)
        .where(inArray(bookmarks.challengeId, candidateIds))
        .groupBy(bookmarks.challengeId),
    ]);
    const views = new Map(viewRows.map((row) => [row.challengeId, Number(row.total)]));
    const bookmarkCounts = new Map(bookmarkRows.map((row) => [row.challengeId, Number(row.total)]));
    const history = await this.getRecommendationHistory(userId, candidateIds);

    const ranked = candidates
      // 이미 지원한 공모전은 다시 추천하지 않는다.
      .filter((challenge) => !history.appliedIds.has(challenge.id))
      .map((challenge) => {
        const interestScore =
          interests.filter((interest) => interestsMatch(interest, challenge.category)).length * 100;
        const popularityScore =
          Math.min(views.get(challenge.id) ?? 0, 50) +
          3 * Math.min(bookmarkCounts.get(challenge.id) ?? 0, 20);
        const semoFormBoost = challenge.recruitMethod === 'seMOchall' ? SEMO_FORM_BOOST : 0;
        const historyScore = this.scoreRecommendationHistory(challenge, history);
        return {
          challenge,
          score: interestScore + popularityScore + semoFormBoost + historyScore,
        };
      })
      .sort(
        (left, right) =>
          right.score - left.score ||
          right.challenge.createdAt.getTime() - left.challenge.createdAt.getTime() ||
          left.challenge.id.localeCompare(right.challenge.id),
      )
      .slice(0, limit)
      .map(({ challenge }) => challenge);
    // 후보 집계에서 이미 구한 북마크 수를 재사용한다(추가 쿼리 없음).
    const withUrls = await this.withPosterUrls(ranked);
    return {
      items: withUrls.map((item) => ({
        ...item,
        bookmarkCount: bookmarkCounts.get(item.id) ?? 0,
      })),
    };
  }

  /** 사용자의 최근 조회·북마크·지원 공모전에서 분야·주제 선호 가중치를 만든다. */
  private async getRecommendationHistory(userId: string, candidateIds: string[]) {
    const [viewRows, bookmarkRows, applicationRows] = await Promise.all([
      this.db
        .select({ challengeId: challengeViews.challengeId })
        .from(challengeViews)
        .where(eq(challengeViews.userId, userId))
        .orderBy(desc(challengeViews.createdAt))
        .limit(50),
      this.db
        .select({ challengeId: bookmarks.challengeId })
        .from(bookmarks)
        .where(eq(bookmarks.userId, userId))
        .orderBy(desc(bookmarks.createdAt))
        .limit(100),
      // 지원 제외는 최근 100건 창에 걸리지 않도록 후보 전체를 대상으로 확인한다.
      this.db
        .select({ challengeId: applications.challengeId })
        .from(applications)
        .where(
          and(
            eq(applications.userId, userId),
            inArray(applications.challengeId, candidateIds),
            effectiveApplicationCondition,
          ),
        ),
    ]);
    const viewedIds = new Set(viewRows.map((row) => row.challengeId));
    const bookmarkedIds = new Set(bookmarkRows.map((row) => row.challengeId));
    const appliedIds = new Set(applicationRows.map((row) => row.challengeId));
    const historyIds = [...new Set([...viewedIds, ...bookmarkedIds, ...appliedIds])];
    const categoryWeights = new Map<string, number>();
    const topicWeights = new Map<string, number>();
    if (historyIds.length === 0) return { appliedIds, categoryWeights, topicWeights };

    const historyChallenges = await this.db
      .select({ id: challenges.id, category: challenges.category, topics: challenges.topics })
      .from(challenges)
      .where(inArray(challenges.id, historyIds));
    for (const item of historyChallenges) {
      // 지원·북마크는 명시적 관심 신호라 조회보다 높게 반영한다.
      const weight =
        (appliedIds.has(item.id) ? 40 : 0) +
        (bookmarkedIds.has(item.id) ? 25 : 0) +
        (viewedIds.has(item.id) ? 10 : 0);
      for (const category of splitChallengeCategories(item.category)) {
        categoryWeights.set(category, (categoryWeights.get(category) ?? 0) + weight);
      }
      for (const topic of item.topics ?? []) {
        const normalized = topic.trim();
        if (normalized) topicWeights.set(normalized, (topicWeights.get(normalized) ?? 0) + weight);
      }
    }
    return { appliedIds, categoryWeights, topicWeights };
  }

  private scoreRecommendationHistory(
    candidate: { category: string | null; topics: string[] | null },
    history: {
      categoryWeights: Map<string, number>;
      topicWeights: Map<string, number>;
    },
  ) {
    if (history.categoryWeights.size === 0 && history.topicWeights.size === 0) return 0;
    const categoryScore = splitChallengeCategories(candidate.category).reduce((sum, category) => {
      const direct = history.categoryWeights.get(category);
      if (direct !== undefined) return sum + direct;
      let best = 0;
      for (const [historyCategory, weight] of history.categoryWeights) {
        if (
          interestsMatch(historyCategory, category) ||
          interestsMatch(category, historyCategory)
        ) {
          best = Math.max(best, weight);
        }
      }
      return sum + best;
    }, 0);
    const topicScore = (candidate.topics ?? []).reduce(
      (sum, topic) => sum + (history.topicWeights.get(topic.trim()) ?? 0),
      0,
    );
    // 이력 점수가 명시적 관심분야(분야당 100점)를 무제한 압도하지 않도록 후보당 150점으로 제한한다.
    return Math.min(150, categoryScore + topicScore);
  }

  private async statWithDelta(
    table: typeof challengeViews | typeof bookmarks,
    whereEq: ReturnType<typeof eq>,
    sevenDaysAgo: Date,
  ) {
    const totalRows = await this.db
      .select({ value: count() })
      .from(table as typeof challengeViews)
      .where(whereEq);
    const beforeRows = await this.db
      .select({ value: count() })
      .from(table as typeof challengeViews)
      .where(and(whereEq, lt(table.createdAt, sevenDaysAgo)));

    const value = Number(totalRows[0]?.value ?? 0);
    const beforeValue = Number(beforeRows[0]?.value ?? 0);
    const deltaPercent =
      beforeValue === 0 ? (value > 0 ? 100 : 0) : ((value - beforeValue) / beforeValue) * 100;
    return { value, deltaPercent: Math.round(deltaPercent * 10) / 10 };
  }

  private async getApplicantDistribution(challengeId: string) {
    const rows = await this.db
      .select({ role: applications.role, total: count() })
      .from(applications)
      .innerJoin(challenges, eq(applications.challengeId, challenges.id))
      .where(
        and(
          eq(applications.challengeId, challengeId),
          // 유료 챌린지의 미결제 신청 시도(pending 주문만 있는 행)는 아직 실제
          // 신청이 아니므로 지원자 통계에서 제외한다 — 주문이 paid에 도달한 것만 집계.
          effectiveApplicationCondition,
        ),
      )
      .groupBy(applications.role);

    const total = rows.reduce((sum, row) => sum + Number(row.total), 0);
    if (total === 0) return [];
    return rows.map((row) => ({
      label: row.role ?? '미지정',
      value: Math.round((Number(row.total) / total) * 1000) / 10,
    }));
  }

  private async getMonthlyViewCounts(challengeId: string) {
    // 월 경계는 서비스 기준 시간대(KST)로 계산한다 — 서버(UTC)의 로컬 월과 어긋나지 않게.
    const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
    const kst = new Date(Date.now() + KST_OFFSET_MS);
    const monthIndex = (date: Date) => date.getUTCFullYear() * 12 + date.getUTCMonth();
    const currentMonth = monthIndex(kst);
    const rangeStart = new Date(
      Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() - 5, 1) - KST_OFFSET_MS,
    );
    const rows = await this.db
      .select({ createdAt: challengeViews.createdAt })
      .from(challengeViews)
      .where(
        and(eq(challengeViews.challengeId, challengeId), gte(challengeViews.createdAt, rangeStart)),
      );

    const months: { label: string; value: number }[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const target = currentMonth - i;
      const value = rows.filter(
        (row) => monthIndex(new Date(row.createdAt.getTime() + KST_OFFSET_MS)) === target,
      ).length;
      months.push({ label: `${(((target % 12) + 12) % 12) + 1}월`, value });
    }
    return months;
  }
}
