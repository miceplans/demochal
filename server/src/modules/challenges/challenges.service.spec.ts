import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { challenges, type ApplicationFormQuestion } from '../../db/schema.js';
import { ChallengesService } from './challenges.service.js';

type ChallengeRow = {
  id: string;
  category: string | null;
  createdAt: Date;
  status: string;
  endDate: Date | null;
  recruitMethod?: string;
};

function queryChain(rows: unknown[]) {
  const limit = vi.fn().mockResolvedValue(rows);
  // 정렬 뒤 limit 없이 바로 await하는 경우(합격확률순 후보 전체 조회)도 rows로 풀리게 한다.
  const orderBy = vi.fn().mockReturnValue(Object.assign(Promise.resolve(rows), { limit }));
  const groupBy = vi.fn().mockResolvedValue(rows);
  // 집계(count) 쿼리처럼 where()에서 바로 await하는 경우도 rows로 풀리게 한다.
  const where = vi
    .fn()
    .mockReturnValue(Object.assign(Promise.resolve(rows), { limit, orderBy, groupBy }));
  const innerJoin = vi.fn().mockReturnValue({ where });
  const from = vi.fn().mockReturnValue({ where, innerJoin });
  return { from, where, orderBy, groupBy };
}

// 최근 본 공모전 id 조회(from → innerJoin → where → groupBy → orderBy → limit).
function recentViewsQuery(challengeIds: string[]) {
  const limit = vi.fn().mockResolvedValue(challengeIds.map((challengeId) => ({ challengeId })));
  const orderBy = vi.fn().mockReturnValue({ limit });
  const groupBy = vi.fn().mockReturnValue({ orderBy });
  const where = vi.fn().mockReturnValue({ groupBy });
  const innerJoin = vi.fn().mockReturnValue({ where });
  return { from: vi.fn().mockReturnValue({ innerJoin }), limit };
}

function createService(
  user: { interests: string[]; onboardingSurvey?: unknown } | undefined,
  candidates: ChallengeRow[],
  views: { challengeId: string; total: number }[] = [],
  bookmarkCounts: { challengeId: string; total: number }[] = [],
) {
  const db = { select: vi.fn() } as any;
  const candidatesQuery = queryChain(candidates);
  db.select
    // 최근 본 공모전·지원 이력이 없으면 관심분야 기반으로 추천한다.
    .mockReturnValueOnce(recentViewsQuery([]))
    .mockReturnValueOnce(queryChain([]))
    .mockReturnValueOnce(queryChain(user ? [user] : []))
    .mockReturnValueOnce(candidatesQuery)
    .mockReturnValueOnce(queryChain(views))
    .mockReturnValueOnce(queryChain(bookmarkCounts));
  const files = createFilesStub();
  return {
    service: new ChallengesService(db, {} as any, files as any),
    candidatesQuery,
    files,
  };
}

// posterFileId 검증/포스터 URL 해결은 FilesService 책임 — 스텁으로 고정 동작을 돌려준다.
function createFilesStub(overrides: Record<string, unknown> = {}) {
  return {
    assertReadyPublic: vi.fn().mockResolvedValue({ id: 'file-1' }),
    resolvePublicUrl: vi.fn().mockResolvedValue(null),
    resolvePublicUrls: vi.fn().mockResolvedValue(new Map()),
    resolveThumbnailUrl: vi.fn().mockResolvedValue(null),
    resolveThumbnailUrls: vi.fn(async (items: unknown[]): Promise<(string | null)[]> =>
      items.map(() => null),
    ),
    ...overrides,
  };
}

function challenge(id: string, category: string | null, createdAt: string): ChallengeRow {
  return {
    id,
    category,
    createdAt: new Date(createdAt),
    status: 'published',
    endDate: new Date('2030-01-01'),
  };
}

function referencesColumn(node: any, column: unknown, seen = new Set<unknown>()): boolean {
  if (node === column) return true;
  if (!node || typeof node !== 'object' || seen.has(node)) return false;
  seen.add(node);
  if (Array.isArray(node)) return node.some((chunk) => referencesColumn(chunk, column, seen));
  return Array.isArray(node.queryChunks) && referencesColumn(node.queryChunks, column, seen);
}

function collectSqlValues(node: any, values: unknown[] = []): unknown[] {
  if (typeof node === 'string' || node instanceof Date) values.push(node);
  if (node?.constructor?.name === 'Param') values.push(node.value);
  if (Array.isArray(node?.value))
    node.value.forEach((chunk: any) => collectSqlValues(chunk, values));
  if (Array.isArray(node)) node.forEach((chunk) => collectSqlValues(chunk, values));
  if (Array.isArray(node?.queryChunks))
    node.queryChunks.forEach((chunk: any) => collectSqlValues(chunk, values));
  return values;
}

describe('ChallengesService.listRecommended', () => {
  it('ranks interest matches first and normalizes IT/SW against IT · 소프트웨어', async () => {
    const matching = challenge('matching', 'IT/SW', '2029-01-01');
    const popular = challenge('popular', '디자인', '2029-02-01');
    const { service } = createService(
      { interests: ['IT · 소프트웨어'], onboardingSurvey: { interests: ['IT · 소프트웨어'] } },
      [matching, popular],
      [{ challengeId: 'popular', total: 49 }],
      [{ challengeId: 'popular', total: 15 }],
    );

    const result = await service.listRecommended('user-1');

    expect(result.items.map((item) => item.id)).toEqual(['matching', 'popular']);
  });

  it('attaches the public poster and thumbnail URLs to each recommended item', async () => {
    const withPoster = {
      ...challenge('with-poster', 'IT/SW', '2029-01-01'),
      posterFileId: 'file-p',
      thumbnailFileId: 'file-t',
    };
    const withoutPoster = { ...challenge('no-poster', '디자인', '2029-01-02'), posterFileId: null };
    const { service, files } = createService({ interests: [] }, [withPoster, withoutPoster]);
    files.resolvePublicUrls.mockResolvedValue(
      new Map([['file-p', 'https://cdn.example.com/p.webp']]),
    );
    files.resolveThumbnailUrls.mockImplementation(async (items) =>
      (items as { thumbnailFileId: string | null }[]).map((item) =>
        item.thumbnailFileId === 'file-t' ? 'https://cdn.example.com/t.webp' : null,
      ),
    );

    const result = await service.listRecommended('user-1');

    const urls = Object.fromEntries(result.items.map((item) => [item.id, item.posterUrl]));
    expect(urls).toEqual({ 'with-poster': 'https://cdn.example.com/p.webp', 'no-poster': null });
    const thumbnails = Object.fromEntries(result.items.map((item) => [item.id, item.thumbnailUrl]));
    expect(thumbnails).toEqual({
      'with-poster': 'https://cdn.example.com/t.webp',
      // 썸네일이 없는 기존 공고는 null — 클라이언트가 posterUrl로 폰백한다.
      'no-poster': null,
    });
  });

  it('does not match short ASCII interest tokens as substrings of unrelated categories', async () => {
    const mail = challenge('mail', '메일/CRM 마케팅', '2029-02-01');
    const digital = challenge('digital', 'Digital 아트', '2029-02-01');
    const ai = challenge('ai', 'AI', '2029-01-01');
    const { service } = createService({ interests: ['데이터 · AI', 'IT · 소프트웨어'] }, [
      mail,
      digital,
      ai,
    ]);

    const result = await service.listRecommended('user-1');

    expect(result.items.map((item) => item.id)).toEqual(['ai', 'digital', 'mail']);
  });

  it('scores views and bookmarks independently, including their caps', async () => {
    const viewWinner = challenge('view-winner', '디자인', '2029-01-01');
    const almostViewWinner = challenge('almost-view-winner', '창업', '2029-01-01');
    const bookmarkWinner = challenge('bookmark-winner', '영상', '2029-01-01');
    const cappedViews = challenge('capped-views', '사진', '2029-01-01');
    const cappedBookmarks = challenge('capped-bookmarks', '음악', '2029-01-01');
    const exactBookmarkCap = challenge('exact-bookmark-cap', '문학', '2029-02-01');
    const { service } = createService(
      { interests: [] },
      [
        almostViewWinner,
        viewWinner,
        bookmarkWinner,
        cappedViews,
        cappedBookmarks,
        exactBookmarkCap,
      ],
      [
        { challengeId: 'view-winner', total: 50 },
        { challengeId: 'almost-view-winner', total: 49 },
        { challengeId: 'capped-views', total: 999 },
      ],
      [
        { challengeId: 'bookmark-winner', total: 20 },
        { challengeId: 'capped-bookmarks', total: 999 },
        { challengeId: 'exact-bookmark-cap', total: 20 },
      ],
    );

    const result = await service.listRecommended('user-1');

    expect(result.items.map((item) => item.id)).toEqual([
      'exact-bookmark-cap',
      'bookmark-winner',
      'capped-bookmarks',
      'capped-views',
      'view-winner',
      'almost-view-winner',
    ]);
  });

  it('uses a published and unexpired candidate condition without failing for a missing user', async () => {
    const { service, candidatesQuery } = createService(undefined, []);

    await expect(service.listRecommended('missing-user')).resolves.toEqual({ items: [] });
    const condition = candidatesQuery.where.mock.calls[0]![0];
    const values = collectSqlValues(condition);

    expect(referencesColumn(condition, challenges.status)).toBe(true);
    expect(referencesColumn(condition, challenges.endDate)).toBe(true);
    expect(values).toContain('published');
    expect(values.some((value) => value instanceof Date)).toBe(true);
  });

  it('defaults to six results and clamps the requested limit from one through twenty', async () => {
    const candidates = Array.from({ length: 21 }, (_, index) =>
      challenge(String(index).padStart(2, '0'), '기타', new Date(2029, 0, index + 1).toISOString()),
    );
    const low = createService({ interests: [] }, candidates);
    const high = createService({ interests: [] }, candidates);
    const defaultLimit = createService({ interests: [] }, candidates);

    const [lowResult, highResult, defaultResult] = await Promise.all([
      low.service.listRecommended('user-1', 0),
      high.service.listRecommended('user-1', 999),
      defaultLimit.service.listRecommended('user-1'),
    ]);

    expect(lowResult.items).toHaveLength(1);
    expect(highResult.items).toHaveLength(20);
    expect(defaultResult.items).toHaveLength(6);
  });

  it('boosts seMOchall application-form challenges above equally scored external ones', async () => {
    const semo = { ...challenge('semo', '디자인', '2029-01-01'), recruitMethod: 'seMOchall' };
    const external = {
      ...challenge('external', '디자인', '2029-02-01'),
      recruitMethod: 'external',
    };
    const { service } = createService({ interests: [] }, [semo, external]);

    const result = await service.listRecommended('user-1');

    expect(result.items.map((item) => item.id)).toEqual(['semo', 'external']);
  });

  it('keeps a double interest match above the boost but not the popularity cap', async () => {
    const semoPlain = {
      ...challenge('semo-plain', '기타', '2029-01-01'),
      recruitMethod: 'seMOchall',
    };
    const popularExternal = {
      ...challenge('popular-external', '기타', '2029-02-01'),
      recruitMethod: 'external',
    };
    const doubleInterestExternal = {
      ...challenge('double-interest-external', '디자인/영상', '2029-03-01'),
      recruitMethod: 'external',
    };
    const { service } = createService(
      { interests: ['디자인', '영상'] },
      [semoPlain, popularExternal, doubleInterestExternal],
      [{ challengeId: 'popular-external', total: 999 }],
      [{ challengeId: 'popular-external', total: 999 }],
    );

    const result = await service.listRecommended('user-1');

    // double-interest (200) > boost (150) > popularity cap (110) — the un-boosted
    // candidates carry no popularity signal so the ordering isolates the boost
    // value against both bounds.
    expect(result.items.map((item) => item.id)).toEqual([
      'double-interest-external',
      'semo-plain',
      'popular-external',
    ]);
  });

  it('analyzes only the last ten viewed challenges and excludes applied ones', async () => {
    const card = (id: string, title: string, category: string) => ({
      ...challenge(id, category, '2029-01-01'),
      title,
      topics: [],
      hashtags: [],
      targets: null,
      recruitMethod: 'external',
      viewCount: 0,
    });
    const viewed = card('viewed', '브랜드 디자인 공모전', '디자인');
    const similar = card('similar', '패키지 디자인 공모전', '디자인');
    const applied = card('applied', '포스터 디자인 공모전', '디자인');
    const unrelated = { ...card('unrelated', '백일장', '문학'), viewCount: 9999 };
    const recentViews = recentViewsQuery(['viewed']);
    const candidatesQuery = queryChain([unrelated, applied, similar, viewed]);
    const db = { select: vi.fn() } as any;
    db.select
      .mockReturnValueOnce(recentViews)
      .mockReturnValueOnce(queryChain([{ challengeId: 'applied' }]))
      .mockReturnValueOnce(queryChain([viewed]))
      .mockReturnValueOnce(candidatesQuery)
      .mockReturnValueOnce(queryChain([unrelated, similar]))
      .mockReturnValueOnce(queryChain([{ challengeId: 'similar', total: 2 }]));
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    const result = await service.listRecommended('user-1', 2);

    expect(recentViews.limit).toHaveBeenCalledWith(10);
    expect(result.items.map((item) => [item.id, item.bookmarkCount])).toEqual([
      ['similar', 2],
      ['unrelated', 0],
    ]);
    const condition = candidatesQuery.where.mock.calls[0]![0];
    expect(collectSqlValues(condition)).toEqual(expect.arrayContaining(['published', 'public']));
    expect(referencesColumn(condition, challenges.endDate)).toBe(true);
    // 관심분야(users)나 북마크 이력은 읽지 않는다: 조회 이력·지원·본 공고·후보·카드·북마크 수.
    expect(db.select).toHaveBeenCalledTimes(6);
  });

  it('falls back to interest and popularity ranking when the user has no history', async () => {
    const older = challenge('older', '디자인', '2029-01-01');
    const newer = challenge('newer', '디자인', '2029-02-01');
    const { service } = createService({ interests: ['디자인'] }, [older, newer]);

    const result = await service.listRecommended('user-1');

    expect(result.items.map((item) => item.id)).toEqual(['newer', 'older']);
  });
});

describe('ChallengesService.list', () => {
  type ListRow = {
    id: string;
    status: string;
    createdAt: Date;
    endDate: Date;
    viewCount: number;
  };

  function row(
    id: string,
    overrides: Partial<Pick<ListRow, 'status' | 'createdAt' | 'endDate'>> & {
      viewCount?: number;
    } = {},
  ): ListRow {
    return {
      id,
      status: overrides.status ?? 'published',
      createdAt: overrides.createdAt ?? new Date('2029-01-01T00:00:00Z'),
      endDate: overrides.endDate ?? new Date('2030-01-01T00:00:00Z'),
      viewCount: overrides.viewCount ?? 0,
    };
  }

  function createListService(rows: unknown[], teamCounts: unknown[] = []) {
    const limit = vi.fn().mockResolvedValue(rows);
    const orderBy = vi.fn().mockReturnValue({ limit });
    // 팀 수 집계(withTeamCounts)는 where(...).groupBy(...)로 끝난다.
    const groupBy = vi.fn().mockResolvedValue(teamCounts);
    const where = vi.fn().mockReturnValue({ orderBy, limit, groupBy });
    const from = vi.fn().mockReturnValue({ where });
    const db = { select: vi.fn().mockReturnValue({ from }) } as any;
    return {
      service: new ChallengesService(db, {} as any, createFilesStub() as any),
      db,
      where,
      orderBy,
    };
  }

  function whereValues(where: ReturnType<typeof createListService>['where']) {
    return collectSqlValues(where.mock.calls[0]![0]);
  }

  it('leaves heavy detail-only columns out of the card list', async () => {
    const { service, db } = createListService([row('c1')]);
    const result = await service.list({ limit: 20 });

    const columns = Object.keys(db.select.mock.calls[0]![0]);
    for (const column of ['description', 'applicationForm', 'attachments', 'feeAccountNumber']) {
      expect(columns).not.toContain(column);
    }
    expect(columns).toEqual(expect.arrayContaining(['id', 'title', 'updatedAt', 'posterFileId']));
    expect(result.items[0]).not.toHaveProperty('description');
  });

  it('adds descriptions with a separate query only when includeDescription is set', async () => {
    const limit = vi.fn().mockResolvedValue([row('c1')]);
    const descriptionWhere = vi.fn().mockResolvedValue([{ id: 'c1', description: '본문' }]);
    const db = {
      select: vi.fn((columns: Record<string, unknown>) => ({
        from: () => ({
          where:
            'description' in columns
              ? descriptionWhere
              : () => ({
                  orderBy: () => ({ limit }),
                  groupBy: vi.fn().mockResolvedValue([]),
                }),
        }),
      })),
    } as any;
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    const result = await service.list({ limit: 20, includeDescription: true });

    expect(result.items[0]).toMatchObject({ id: 'c1', description: '본문' });
    expect(descriptionWhere).toHaveBeenCalledTimes(1);
  });

  // drizzle의 asc()/desc() 래퍼가 StringChunk(' asc'/' desc')를 포함하므로 청크 문자열을 모아 방향을 본다.
  function directionOf(node: unknown): 'asc' | 'desc' | undefined {
    const chunks: string[] = [];
    const walk = (current: any, seen: Set<unknown>) => {
      if (!current || typeof current !== 'object' || seen.has(current)) return;
      seen.add(current);
      if (
        Array.isArray(current.value) &&
        current.value.every((part: unknown) => typeof part === 'string')
      ) {
        chunks.push(...current.value);
      }
      for (const key of ['queryChunks', 'value'] as const) {
        if (Array.isArray(current[key])) {
          current[key].forEach((part: unknown) => walk(part, seen));
        }
      }
    };
    walk(node, new Set());
    return chunks.some((chunk) => chunk.includes(' desc'))
      ? 'desc'
      : chunks.some((chunk) => chunk.includes(' asc'))
        ? 'asc'
        : undefined;
  }

  it('attaches recruiting team counts per challenge (0 when none)', async () => {
    const { service } = createListService([row('a'), row('b')], [{ challengeId: 'a', total: 3 }]);

    const result = await service.list({ limit: 20 });

    expect(result.items.map((item) => [item.id, item.teamCount])).toEqual([
      ['a', 3],
      ['b', 0],
    ]);
  });

  it('always excludes drafts from the public list', async () => {
    const { service, where } = createListService([]);

    await service.list({ limit: 20 });

    const condition = where.mock.calls[0]![0];
    expect(referencesColumn(condition, challenges.status)).toBe(true);
    expect(whereValues(where)).toEqual(expect.arrayContaining(['published', 'closed']));
  });

  it('adds a closed exclusion only when includeClosed is false', async () => {
    const withClosed = createListService([]);
    await withClosed.service.list({ limit: 20, includeClosed: true });
    const withoutClosed = createListService([]);
    await withoutClosed.service.list({ limit: 20, includeClosed: false });

    // 공개 상태 allowlist에 포함된 closed 1개에 더해, includeClosed=false일 때만 exclusion이 하나 추가된다.
    expect(whereValues(withClosed.where).filter((value) => value === 'closed')).toHaveLength(1);
    expect(whereValues(withoutClosed.where).filter((value) => value === 'closed')).toHaveLength(2);
  });

  it('filters by theme categories and title keywords', async () => {
    const { service, where } = createListService([]);

    await service.list({ limit: 20, theme: 'planning-idea' });

    const condition = where.mock.calls[0]![0];
    expect(referencesColumn(condition, challenges.category)).toBe(true);
    expect(referencesColumn(condition, challenges.title)).toBe(true);
    expect(whereValues(where)).toEqual(expect.arrayContaining(['기획', '%아이디어%']));
  });

  it('limits the design theme to design-only categories or design titles', async () => {
    const { service, where } = createListService([]);

    await service.list({ limit: 20, theme: 'design' });

    expect(whereValues(where)).toEqual(expect.arrayContaining(['디자인', '건축', '%디자인%']));
  });

  it.each([
    ['extracurricular', ['대외활동/강연', '대외활동', '%대외활동%', '%서포터즈%']],
    ['lecture', ['강연/교육', '대외활동/강연', '강연/강의', '%강연%', '%세미나%', '%특강%']],
    ['lifestyle', ['생활/사회', '%건강%', '%공공%', '%금융%']],
  ])('filters the %s theme by its categories and title keywords', async (theme, expected) => {
    const { service, where } = createListService([]);

    await service.list({ limit: 20, theme });

    const condition = where.mock.calls[0]![0];
    expect(referencesColumn(condition, challenges.category)).toBe(true);
    expect(referencesColumn(condition, challenges.title)).toBe(true);
    expect(whereValues(where)).toEqual(expect.arrayContaining(expected));
  });

  it('narrows a theme to one topic and keeps undecided challenges in it', async () => {
    const { service, where } = createListService([]);

    await service.list({ limit: 20, theme: 'it', topic: '과학' });

    const { sql: text, params } = new PgDialect().sqlToQuery(where.mock.calls[0]![0]);
    expect(params).toEqual(expect.arrayContaining(['과학', '%과학%', '%소프트웨어%']));
    // 어느 주제에도 안 걸리는 공고를 살리는 NOT 조건.
    expect(text).toMatch(/ or not \(/);
  });

  it('keeps undecided challenges out of the e-스포츠 topic', async () => {
    const { service, where } = createListService([]);

    await service.list({ limit: 20, theme: 'sports', topic: 'e-스포츠' });

    const { sql: text, params } = new PgDialect().sqlToQuery(where.mock.calls[0]![0]);
    expect(params).toContain('%e스포츠%');
    expect(text).not.toMatch(/ or not \(/);
  });

  it.each([
    { theme: 'it', topic: '디자인' },
    { theme: 'it', topic: 'toString' },
    { theme: 'extracurricular', topic: '대외활동' },
    { topic: '과학' },
  ])('rejects a topic outside its theme: %o', async (options) => {
    const { service } = createListService([]);

    await expect(service.list({ limit: 20, ...options })).rejects.toThrow(BadRequestException);
  });

  it('rejects unknown themes', async () => {
    const { service } = createListService([]);

    await expect(service.list({ limit: 20, theme: 'toString' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('filters by any stored category and searches title/category with ILIKE', async () => {
    const { service, where } = createListService([]);

    await service.list({ limit: 20, category: '디자인', q: '해커톤' });

    const condition = where.mock.calls[0]![0];
    const values = whereValues(where);
    expect(referencesColumn(condition, challenges.category)).toBe(true);
    expect(referencesColumn(condition, challenges.title)).toBe(true);
    expect(values).toContain('디자인');
    expect(values).toContain('%해커톤%');
  });

  it('expands a new 12-field category to the legacy categories it covers', async () => {
    const { service, where } = createListService([]);

    await service.list({ limit: 20, category: 'IT/과학,강연/교육' });

    const values = whereValues(where);
    expect(values).toEqual(
      expect.arrayContaining([
        'IT/과학',
        'IT/SW',
        '과학',
        'IT/AI/데이터',
        '강연/교육',
        '강연/강의',
      ]),
    );
    expect(values).not.toContain('디자인');
  });

  it('accepts comma-separated categories and applies target, organizer and prize filters', async () => {
    const { service, where } = createListService([]);

    await service.list({
      limit: 20,
      category: 'IT/SW,디자인',
      targets: '대학생,일반인',
      organizerType: '대기업',
      prizeMin: 3000,
      prizeMax: 8000,
    });

    const condition = where.mock.calls[0]![0];
    const values = whereValues(where);
    expect(referencesColumn(condition, challenges.category)).toBe(true);
    expect(referencesColumn(condition, challenges.targets)).toBe(true);
    expect(referencesColumn(condition, challenges.organizerType)).toBe(true);
    expect(referencesColumn(condition, challenges.prizeAmount)).toBe(true);
    expect(values).toEqual(
      expect.arrayContaining(['IT/SW', '디자인', '대학생', '일반인', '대기업', 3000, 8000]),
    );
  });

  it('orders by endDate ascending for the deadline sort', async () => {
    const { service, orderBy } = createListService([]);

    await service.list({ limit: 20, sort: 'deadline' });

    const primary = orderBy.mock.calls[0]![0];
    const tiebreak = orderBy.mock.calls[0]![1];
    expect(referencesColumn(primary, challenges.endDate)).toBe(true);
    expect(directionOf(primary)).toBe('asc');
    expect(referencesColumn(tiebreak, challenges.id)).toBe(true);
  });

  it('orders by viewCount plus bookmark count descending for the popular sort', async () => {
    const { service, orderBy } = createListService([]);

    await service.list({ limit: 20, sort: 'popular' });

    const primary = orderBy.mock.calls[0]![0];
    const tiebreak = orderBy.mock.calls[0]![1];
    expect(referencesColumn(primary, challenges.viewCount)).toBe(true);
    expect(directionOf(primary)).toBe('desc');
    expect(referencesColumn(tiebreak, challenges.id)).toBe(true);
  });

  it('rejects an unknown sort value', async () => {
    const { service, db } = createListService([]);

    await expect(service.list({ limit: 20, sort: 'hot' })).rejects.toThrow('sort must be one of');
    expect(db.select).not.toHaveBeenCalled();
  });

  it('continues past rows sharing the same endDate via the compound cursor', async () => {
    const shared = new Date('2030-01-01T00:00:00Z');
    // 마감일이 같은 3건 중 1걸 이미 소비한 뒤(커서) 나머지 2걸 가져온다.
    const same1 = row('00000000-0000-4000-8000-000000000002', { endDate: shared });
    const after = row('00000000-0000-4000-8000-000000000003', {
      endDate: new Date('2030-02-01T00:00:00Z'),
    });
    const { service, where } = createListService([same1, after]);

    const result = await service.list({
      limit: 20,
      sort: 'deadline',
      cursor: `${shared.toISOString()}|00000000-0000-4000-8000-000000000001`,
    });

    const condition = where.mock.calls[0]![0];
    const values = whereValues(where);
    expect(referencesColumn(condition, challenges.endDate)).toBe(true);
    expect(referencesColumn(condition, challenges.id)).toBe(true);
    expect(
      values.some((value) => value instanceof Date && value.getTime() === shared.getTime()),
    ).toBe(true);
    expect(values).toContain('00000000-0000-4000-8000-000000000001');
    expect(result.items.map((item: ListRow) => item.id)).toEqual([
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003',
    ]);
  });

  it('continues past rows sharing the same viewCount via the compound cursor', async () => {
    const sameA = row('00000000-0000-4000-8000-000000000005', { viewCount: 10 });
    const lower = row('00000000-0000-4000-8000-000000000006', { viewCount: 9 });
    const { service, where } = createListService([sameA, lower]);

    await service.list({
      limit: 20,
      sort: 'popular',
      cursor: '10|00000000-0000-4000-8000-000000000004',
    });

    const condition = where.mock.calls[0]![0];
    expect(referencesColumn(condition, challenges.viewCount)).toBe(true);
    expect(whereValues(where)).toContain(10);
    expect(whereValues(where)).toContain('00000000-0000-4000-8000-000000000004');
  });

  it('keeps accepting the legacy bare-ISO cursor for the latest sort', async () => {
    const { service, where } = createListService([]);

    await service.list({ limit: 20, sort: 'latest', cursor: '2029-01-01T00:00:00.000Z' });

    const condition = where.mock.calls[0]![0];
    expect(referencesColumn(condition, challenges.createdAt)).toBe(true);
    expect(
      whereValues(where).some(
        (value) =>
          value instanceof Date && value.getTime() === Date.parse('2029-01-01T00:00:00.000Z'),
      ),
    ).toBe(true);
  });

  it('rejects a bare-ISO cursor for non-latest sorts and malformed cursors', async () => {
    const { service } = createListService([]);

    await expect(
      service.list({ limit: 20, sort: 'deadline', cursor: '2030-01-01T00:00:00.000Z' }),
    ).rejects.toThrow('compound');
    await expect(service.list({ limit: 20, sort: 'latest', cursor: 'not-a-date' })).rejects.toThrow(
      'cursor',
    );
    await expect(service.list({ limit: 20, sort: 'popular', cursor: 'abc|id-1' })).rejects.toThrow(
      'number',
    );
  });

  it('encodes the next cursor from the sort column value and id', async () => {
    const items = [
      row('00000000-0000-4000-8000-000000000009', {
        createdAt: new Date('2029-05-01T00:00:00Z'),
        endDate: new Date('2029-07-01T00:00:00Z'),
        viewCount: 42,
      }),
    ];
    const serviceWith = (rows: unknown[]) => createListService(rows).service;

    const latest = await serviceWith([...items, row('extra')]).list({ limit: 1 });
    expect(latest.nextCursor).toBe('2029-05-01T00:00:00.000Z|00000000-0000-4000-8000-000000000009');

    const deadline = await serviceWith([...items, row('extra')]).list({
      limit: 1,
      sort: 'deadline',
    });
    expect(deadline.nextCursor).toBe(
      '2029-07-01T00:00:00.000Z|00000000-0000-4000-8000-000000000009',
    );

    const popular = await serviceWith([...items, row('extra')]).list({
      limit: 1,
      sort: 'popular',
    });
    expect(popular.nextCursor).toBe('42|00000000-0000-4000-8000-000000000009');

    const done = await serviceWith(items).list({ limit: 5 });
    expect(done.nextCursor).toBeNull();
  });
});

describe('ChallengesService.create', () => {
  function createCapturingService(valuesCalls: Record<string, unknown>[], autoPublish = false) {
    const db = { select: vi.fn(), insert: vi.fn() } as any;
    db.select.mockImplementation(() => queryChain([{ id: 'biz-1' }]));
    db.insert.mockImplementation(() => ({
      values: vi.fn().mockImplementation((captured) => {
        valuesCalls.push(captured);
        return { returning: vi.fn().mockResolvedValue([{ id: 'challenge-1' }]) };
      }),
    }));
    const adminSettings = { isEnabled: vi.fn().mockResolvedValue(autoPublish) };
    return new ChallengesService(db, adminSettings as any, createFilesStub() as any);
  }

  const baseDto = {
    businessId: 'biz-1',
    title: '타이틀',
    description: '설명',
    price: 1000,
    // 유료 공고는 계좌 입금 또는 자체 결제 링크가 필수다.
    feePaymentMethod: 'external_link' as const,
    feePaymentUrl: 'https://pay.example',
    host: '세모챌',
    startDate: '2029-01-01T00:00:00Z',
    endDate: '2029-02-01T00:00:00Z',
  };

  it('persists recruitMethod when provided and defaults to external when omitted', async () => {
    const valuesCalls: Record<string, unknown>[] = [];
    const service = createCapturingService(valuesCalls);

    await service.create(
      { ...baseDto, recruitMethod: 'seMOchall', recruitUrl: undefined } as any,
      'user-1',
    );
    await service.create({ ...baseDto, recruitUrl: 'https://example.com/apply' } as any, 'user-1');

    expect(valuesCalls[0]).toMatchObject({ recruitMethod: 'seMOchall' });
    expect(valuesCalls[1]).toMatchObject({ recruitMethod: 'external' });
  });

  it('저장 시 주최·주관·행사 기간과 대상 기타 입력을 함께 기록한다', async () => {
    const valuesCalls: Record<string, unknown>[] = [];
    const service = createCapturingService(valuesCalls);

    await service.create(
      {
        ...baseDto,
        recruitUrl: 'https://example.com/apply',
        host: ' 주최사 ',
        supervisor: '주관사',
        sponsor: '  ',
        eventStartDate: '2029-03-01T00:00:00Z',
        eventEndDate: '2029-03-02T00:00:00Z',
        targets: ['기타'],
        targetOther: '서울 거주자',
      } as any,
      'user-1',
    );

    expect(valuesCalls[0]).toMatchObject({
      host: '주최사',
      supervisor: '주관사',
      sponsor: null,
      supporter: null,
      targetOther: '서울 거주자',
      eventStartDate: new Date('2029-03-01T00:00:00Z'),
      eventEndDate: new Date('2029-03-02T00:00:00Z'),
      attachments: [],
    });
  });

  it('행사 기간은 시작·종료를 함께 보내야 하고 종료가 앞서면 거절한다', async () => {
    const service = createCapturingService([]);
    const dto = { ...baseDto, recruitUrl: 'https://example.com/apply' };
    await expect(
      service.create({ ...dto, eventStartDate: '2029-03-01T00:00:00Z' } as any, 'user-1'),
    ).rejects.toThrow('행사 기간');
    await expect(
      service.create(
        {
          ...dto,
          eventStartDate: '2029-03-02T00:00:00Z',
          eventEndDate: '2029-03-01T00:00:00Z',
        } as any,
        'user-1',
      ),
    ).rejects.toThrow('행사 종료일');
  });

  it('keeps owner-requested published as draft until an admin approves when auto publish is off', async () => {
    const valuesCalls: Record<string, unknown>[] = [];
    const service = createCapturingService(valuesCalls);
    const url = 'https://example.com/apply';

    await service.create({ ...baseDto, recruitUrl: url, status: 'published' } as any, 'user-1');
    await service.create({ ...baseDto, recruitUrl: url, status: 'draft' } as any, 'user-1');
    await service.create({ ...baseDto, recruitUrl: url } as any, 'user-1');

    expect(valuesCalls.map((call) => call.status)).toEqual(['draft', 'draft', 'draft']);
  });

  it('honors the requested status, defaulting to published, when auto publish is on', async () => {
    const valuesCalls: Record<string, unknown>[] = [];
    const service = createCapturingService(valuesCalls, true);
    const url = 'https://example.com/apply';

    await service.create({ ...baseDto, recruitUrl: url, status: 'published' } as any, 'user-1');
    await service.create({ ...baseDto, recruitUrl: url, status: 'draft' } as any, 'user-1');
    await service.create({ ...baseDto, recruitUrl: url } as any, 'user-1');

    expect(valuesCalls.map((call) => call.status)).toEqual(['published', 'draft', 'published']);
    // 게시 시각은 게시 상태로 저장될 때만 남긴다('새 챌린지' 알림 기준).
    expect(valuesCalls[0]?.publishedAt).toBeInstanceOf(Date);
    expect(valuesCalls[1]?.publishedAt).toBeNull();
  });

  it('forbids the owner from publishing a draft while auto publish is off', async () => {
    const db = { select: vi.fn(), update: vi.fn() } as any;
    const chain: any = {
      from: () => chain,
      innerJoin: () => chain,
      where: () => chain,
      limit: async () => [{ id: 'c1', status: 'draft', businessId: 'biz-1' }],
    };
    db.select.mockImplementation(() => chain);
    const adminSettings = { isEnabled: vi.fn().mockResolvedValue(false) };
    const service = new ChallengesService(db, adminSettings as any, createFilesStub() as any);

    await expect(
      service.updateStatus('c1', { status: 'published' } as any, 'user-1'),
    ).rejects.toThrow('관리자 승인');
    expect(db.update).not.toHaveBeenCalled();
  });

  it('records publishedAt when the owner publishes a draft, but not when closing', async () => {
    const setCalls: Record<string, unknown>[] = [];
    const run = async (current: string, next: 'published' | 'closed') => {
      const chain: any = {
        from: () => chain,
        innerJoin: () => chain,
        where: () => chain,
        limit: async () => [{ id: 'c1', status: current, businessId: 'biz-1' }],
      };
      const update: any = {
        set: (values: Record<string, unknown>) => {
          setCalls.push(values);
          return update;
        },
        where: () => update,
        returning: async () => [{ id: 'c1', status: next }],
      };
      const db = { select: () => chain, update: () => update } as any;
      const adminSettings = { isEnabled: vi.fn().mockResolvedValue(true) };
      const service = new ChallengesService(db, adminSettings as any, createFilesStub() as any);
      await service.updateStatus('c1', { status: next } as any, 'user-1');
    };

    await run('draft', 'published');
    await run('published', 'closed');

    expect(setCalls[0]).toEqual({
      status: 'published',
      publishedAt: expect.any(Date),
      updatedAt: expect.any(Date),
    });
    expect(setCalls[1]).toEqual({ status: 'closed', updatedAt: expect.any(Date) });
  });

  it('persists recruitUrl for external recruitMethod and clears any url provided for seMOchall', async () => {
    const valuesCalls: Record<string, unknown>[] = [];
    const service = createCapturingService(valuesCalls);

    await service.create(
      { ...baseDto, recruitMethod: 'external', recruitUrl: 'https://example.com/apply' } as any,
      'user-1',
    );
    await service.create(
      {
        ...baseDto,
        recruitMethod: 'seMOchall',
        recruitUrl: 'https://example.com/ignored',
      } as any,
      'user-1',
    );

    expect(valuesCalls[0]).toMatchObject({
      recruitMethod: 'external',
      recruitUrl: 'https://example.com/apply',
    });
    expect(valuesCalls[1]).toMatchObject({ recruitMethod: 'seMOchall', recruitUrl: null });
  });

  it('rejects creating an external-recruit challenge (default included) without a recruitUrl', async () => {
    const valuesCalls: Record<string, unknown>[] = [];
    const service = createCapturingService(valuesCalls);

    await expect(
      service.create({ ...baseDto, recruitMethod: 'external' } as any, 'user-1'),
    ).rejects.toThrow('외부 지원 링크 URL을 입력해야 합니다.');
    await expect(service.create(baseDto as any, 'user-1')).rejects.toThrow(
      '외부 지원 링크 URL을 입력해야 합니다.',
    );
    expect(valuesCalls).toHaveLength(0);
  });

  it('persists the optional poster and thumbnail file ids on create', async () => {
    const valuesCalls: Record<string, unknown>[] = [];
    const service = createCapturingService(valuesCalls);

    await service.create(
      {
        ...baseDto,
        recruitMethod: 'seMOchall',
        posterFileId: 'file-1',
        thumbnailFileId: 'file-t',
      } as any,
      'user-1',
    );

    expect(valuesCalls[0]).toMatchObject({ posterFileId: 'file-1', thumbnailFileId: 'file-t' });
  });

  it('validates the poster file and rejects create for a missing/pending/private file', async () => {
    const valuesCalls: Record<string, unknown>[] = [];
    const db = { select: vi.fn(), insert: vi.fn() } as any;
    db.select.mockImplementation(() => queryChain([{ id: 'biz-1' }]));
    db.insert.mockImplementation(() => ({
      values: vi.fn().mockImplementation((captured) => {
        valuesCalls.push(captured);
        return { returning: vi.fn().mockResolvedValue([{ id: 'challenge-1' }]) };
      }),
    }));
    const files = createFilesStub({
      assertReadyPublic: vi
        .fn()
        .mockRejectedValue(new BadRequestException('A ready public file is required')),
    });
    const service = new ChallengesService(
      db,
      { isEnabled: vi.fn().mockResolvedValue(false) } as any,
      files as any,
    );

    await expect(
      service.create(
        { ...baseDto, recruitMethod: 'seMOchall', posterFileId: 'file-x' } as any,
        'user-1',
      ),
    ).rejects.toThrow(BadRequestException);
    expect(valuesCalls).toHaveLength(0);
    expect(files.assertReadyPublic).toHaveBeenCalledWith('file-x');
  });
});

describe('ChallengesService.update', () => {
  const owner = { id: 'user-1', role: 'business' };
  const current = {
    startDate: new Date('2030-01-01T00:00:00Z'),
    endDate: new Date('2030-01-31T00:00:00Z'),
  };

  function createUpdateService(rows: unknown[]) {
    const limit = vi.fn().mockResolvedValue(rows);
    const where = vi.fn().mockReturnValue({ limit });
    const innerJoin = vi.fn().mockReturnValue({ where });
    const from = vi.fn().mockReturnValue({ innerJoin });
    const returning = vi.fn().mockResolvedValue([{ id: 'ch-1', title: 'new' }]);
    const set = vi.fn().mockReturnValue({ where: vi.fn().mockReturnValue({ returning }) });
    const db = {
      select: vi.fn().mockReturnValue({ from }),
      update: vi.fn().mockReturnValue({ set }),
    } as any;
    return {
      service: new ChallengesService(db, {} as any, createFilesStub() as any),
      db,
      set,
      where,
    };
  }

  it('updates only the provided fields for the owning business', async () => {
    const { service, set } = createUpdateService([current]);
    const result = await service.update('ch-1', { title: 'new', category: null }, owner);
    expect(result).toEqual({ id: 'ch-1', title: 'new' });
    expect(set).toHaveBeenCalledWith({ updatedAt: expect.any(Date), title: 'new', category: null });
  });

  it('sets, clears (null), and keeps (omitted) homepageUrl on update', async () => {
    const setLink = createUpdateService([current]);
    await setLink.service.update('ch-1', { homepageUrl: 'https://example.com/contest' }, owner);
    expect(setLink.set).toHaveBeenCalledWith(
      expect.objectContaining({ homepageUrl: 'https://example.com/contest' }),
    );

    const clearLink = createUpdateService([current]);
    await clearLink.service.update('ch-1', { homepageUrl: null }, owner);
    expect(clearLink.set).toHaveBeenCalledWith(expect.objectContaining({ homepageUrl: null }));

    const keepLink = createUpdateService([current]);
    await keepLink.service.update('ch-1', { title: '제목만 수정' }, owner);
    expect(keepLink.set).not.toHaveBeenCalledWith(
      expect.objectContaining({ homepageUrl: expect.anything() }),
    );
  });

  it('returns 404 when the challenge is missing or owned by another business', async () => {
    const { service, db } = createUpdateService([]);
    await expect(service.update('ch-1', { title: 'x' }, owner)).rejects.toThrow(
      '챌린지를 찾을 수 없습니다',
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('updates or clears the optional poster and thumbnail file ids', async () => {
    const withPoster = createUpdateService([current]);
    await withPoster.service.update('ch-1', { posterFileId: 'file-1' }, owner);
    // 포스터만 교체하면 이전 포스터의 썸네일이 남지 않도록 함께 비워진다.
    expect(withPoster.set).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      posterFileId: 'file-1',
      thumbnailFileId: null,
    });

    const replacedWithThumbnail = createUpdateService([current]);
    await replacedWithThumbnail.service.update(
      'ch-1',
      { posterFileId: 'file-1', thumbnailFileId: 'file-t' },
      owner,
    );
    expect(replacedWithThumbnail.set).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      posterFileId: 'file-1',
      thumbnailFileId: 'file-t',
    });

    const cleared = createUpdateService([current]);
    await cleared.service.update('ch-1', { posterFileId: null }, owner);
    // 썸네일은 포스터에서 파생되므로 포스터 제거와 함께 비워진다.
    expect(cleared.set).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      posterFileId: null,
      thumbnailFileId: null,
    });

    const withThumbnail = createUpdateService([current]);
    await withThumbnail.service.update('ch-1', { thumbnailFileId: 'file-t' }, owner);
    expect(withThumbnail.set).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      thumbnailFileId: 'file-t',
    });

    const clearedThumbnail = createUpdateService([current]);
    await clearedThumbnail.service.update('ch-1', { thumbnailFileId: null }, owner);
    expect(clearedThumbnail.set).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      thumbnailFileId: null,
    });
  });

  it('rejects update when thumbnailFileId is not a ready public file', async () => {
    const db = { select: vi.fn(), update: vi.fn() } as any;
    const limit = vi.fn().mockResolvedValue([current]);
    const where = vi.fn().mockReturnValue({ limit });
    const innerJoin = vi.fn().mockReturnValue({ where });
    db.select.mockReturnValue({ from: vi.fn().mockReturnValue({ innerJoin }) });
    db.update.mockReturnValue({ set: vi.fn() });
    const files = createFilesStub({
      assertReadyPublic: vi
        .fn()
        .mockRejectedValue(new BadRequestException('A ready public file is required')),
    });
    const service = new ChallengesService(db, {} as any, files as any);

    await expect(service.update('ch-1', { thumbnailFileId: 'file-x' }, owner)).rejects.toThrow(
      BadRequestException,
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('rejects update when posterFileId is not a ready public file', async () => {
    const db = { select: vi.fn(), update: vi.fn() } as any;
    const limit = vi.fn().mockResolvedValue([current]);
    const where = vi.fn().mockReturnValue({ limit });
    const innerJoin = vi.fn().mockReturnValue({ where });
    db.select.mockReturnValue({ from: vi.fn().mockReturnValue({ innerJoin }) });
    db.update.mockReturnValue({ set: vi.fn() });
    const files = createFilesStub({
      assertReadyPublic: vi
        .fn()
        .mockRejectedValue(new BadRequestException('A ready public file is required')),
    });
    const service = new ChallengesService(db, {} as any, files as any);

    await expect(service.update('ch-1', { posterFileId: 'file-x' }, owner)).rejects.toThrow(
      BadRequestException,
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('scopes the lookup to the owner unless the user is an admin', async () => {
    const ownerCall = createUpdateService([current]);
    await ownerCall.service.update('ch-1', { title: 'x' }, owner);
    const adminCall = createUpdateService([current]);
    await adminCall.service.update('ch-1', { title: 'x' }, { id: 'admin-1', role: 'admin' });
    expect(collectSqlValues(ownerCall.where.mock.calls[0]?.[0])).toContain('user-1');
    expect(collectSqlValues(adminCall.where.mock.calls[0]?.[0])).not.toContain('admin-1');
  });

  it('rejects an end date before the (existing) start date', async () => {
    const { service, db } = createUpdateService([current]);
    await expect(
      service.update('ch-1', { endDate: '2029-12-31T00:00:00Z' }, owner),
    ).rejects.toThrow('접수 종료 시각은 시작 시각 이후여야 합니다');
    expect(db.update).not.toHaveBeenCalled();
  });

  it('rejects an empty patch', async () => {
    const { service } = createUpdateService([current]);
    await expect(service.update('ch-1', {}, owner)).rejects.toThrow('수정할 항목이 없습니다');
  });

  it('applies recruitUrl when the existing challenge recruits externally', async () => {
    const { service, set } = createUpdateService([{ ...current, recruitMethod: 'external' }]);
    await service.update('ch-1', { recruitUrl: 'https://example.com/apply' }, owner);
    expect(set).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      recruitUrl: 'https://example.com/apply',
    });
  });

  it('ignores recruitUrl when the existing challenge recruits via seMOchall', async () => {
    const { service, set } = createUpdateService([{ ...current, recruitMethod: 'seMOchall' }]);
    await service.update('ch-1', { title: 'new', recruitUrl: 'https://example.com/apply' }, owner);
    expect(set).toHaveBeenCalledWith({ updatedAt: expect.any(Date), title: 'new' });
  });

  it('switches a seMOchall posting to external together with its recruitUrl', async () => {
    const { service, set } = createUpdateService([{ ...current, recruitMethod: 'seMOchall' }]);
    await service.update(
      'ch-1',
      { recruitMethod: 'external', recruitUrl: 'https://example.com/apply' },
      owner,
    );
    expect(set).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      recruitMethod: 'external',
      recruitUrl: 'https://example.com/apply',
    });
  });

  it('rejects switching to external without a recruitUrl', async () => {
    const { service, db } = createUpdateService([{ ...current, recruitMethod: 'seMOchall' }]);
    await expect(service.update('ch-1', { recruitMethod: 'external' }, owner)).rejects.toThrow(
      '외부 지원 링크 URL을 입력해야 합니다.',
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('clears recruitUrl when switching an external posting to seMOchall', async () => {
    const { service, set } = createUpdateService([
      { ...current, recruitMethod: 'external', recruitUrl: 'https://example.com/apply' },
    ]);
    await service.update('ch-1', { recruitMethod: 'seMOchall' }, owner);
    expect(set).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      recruitMethod: 'seMOchall',
      recruitUrl: null,
    });
  });

  it('does not rewrite recruitUrl when a seMOchall posting stays seMOchall', async () => {
    const { service, set } = createUpdateService([
      { ...current, recruitMethod: 'seMOchall', recruitUrl: null },
    ]);
    await service.update('ch-1', { title: 'new', recruitMethod: 'seMOchall' }, owner);
    expect(set).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      title: 'new',
      recruitMethod: 'seMOchall',
    });
  });

  it('persists applicationForm as-is so a later get returns the same questions', async () => {
    const applicationForm: ApplicationFormQuestion[] = [
      { id: 'q-1', title: '자기소개를 해주세요', type: 'long', options: [], required: true },
      {
        id: 'q-2',
        title: '희망 역할',
        type: 'radio',
        options: ['기획', '디자인', '개발'],
        required: false,
      },
    ];
    const { service, set } = createUpdateService([current]);

    await service.update('ch-1', { applicationForm }, owner);

    expect(set).toHaveBeenCalledWith({ updatedAt: expect.any(Date), applicationForm });
  });
});

describe('ChallengesService.findById', () => {
  it('does not expose a draft row or record a view when the public lookup finds nothing', async () => {
    const limit = vi.fn().mockResolvedValue([]);
    const where = vi.fn().mockReturnValue({ limit });
    const from = vi.fn().mockReturnValue({ where });
    const insert = vi.fn();
    const db = { select: vi.fn().mockReturnValue({ from }), insert } as any;
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    await expect(service.findById('draft-id')).rejects.toThrow('챌린지를 찾을 수 없습니다.');
    expect(collectSqlValues(where.mock.calls[0]?.[0])).toEqual(
      expect.arrayContaining(['published', 'closed']),
    );
    expect(insert).not.toHaveBeenCalled();
  });

  it('returns a draft only through the owner-scoped lookup without recording a public view', async () => {
    const challenge = { id: 'draft-id', status: 'draft', posterFileId: null };
    const limit = vi.fn().mockResolvedValue([{ challenge }]);
    const where = vi.fn().mockReturnValue({ limit });
    const innerJoin = vi.fn().mockReturnValue({ where });
    const from = vi.fn().mockReturnValue({ innerJoin });
    const insert = vi.fn();
    const db = { select: vi.fn().mockReturnValue({ from }), insert } as any;
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    await expect(service.findMineById('draft-id', 'owner-1')).resolves.toMatchObject(challenge);
    expect(collectSqlValues(where.mock.calls[0]?.[0])).toContain('owner-1');
    expect(insert).not.toHaveBeenCalled();
  });

  it('rejects a non-owner from draft detail and stats before aggregation', async () => {
    const limit = vi.fn().mockResolvedValue([]);
    const where = vi.fn().mockReturnValue({ limit });
    const innerJoin = vi.fn().mockReturnValue({ where });
    const from = vi.fn().mockReturnValue({ innerJoin });
    const db = { select: vi.fn().mockReturnValue({ from }) } as any;
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    await expect(service.findMineById('draft-id', 'other-owner')).rejects.toThrow(
      '챌린지를 찾을 수 없습니다.',
    );
    await expect(service.getStatsForOwner('draft-id', 'other-owner')).rejects.toThrow(
      '챌린지를 찾을 수 없습니다.',
    );
    expect(collectSqlValues(where.mock.calls[0]?.[0])).toContain('other-owner');
    expect(db.select).toHaveBeenCalledTimes(2);
  });

  it('rejects draft statistics before running aggregate queries', async () => {
    const db = { select: vi.fn().mockReturnValue(queryChain([])) } as any;
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    await expect(service.getStats('draft-id')).rejects.toThrow('챌린지를 찾을 수 없습니다.');
    expect(db.select).toHaveBeenCalledTimes(1);
  });

  it('returns applicationForm exactly as stored on the row (GET reflects a prior PATCH)', async () => {
    const applicationForm = [
      { id: 'q-1', title: '자기소개', type: 'short', options: [], required: true },
    ];
    const row = { id: 'ch-1', applicationForm };
    const db = {
      select: vi.fn(() => queryChain([row])),
    } as any;
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    const result = await service.findById('ch-1');

    expect(result.applicationForm).toEqual(applicationForm);
  });

  it('returns null applicationForm for a challenge that never had a form saved', async () => {
    const row = { id: 'ch-1', applicationForm: null };
    const db = {
      select: vi.fn(() => queryChain([row])),
    } as any;
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    const result = await service.findById('ch-1');

    expect(result.applicationForm).toBeNull();
  });
});

describe('ChallengesService.findById', () => {
  function createDetailService(rows: unknown[], files: ReturnType<typeof createFilesStub>) {
    const db = { select: vi.fn() } as any;
    db.select.mockImplementation(() => queryChain(rows));
    return new ChallengesService(db, {} as any, files as any);
  }

  it('returns stored viewCount and bookmarkCount without recording a view', async () => {
    const transaction = vi.fn();
    const db = { select: vi.fn(), transaction, insert: vi.fn(), update: vi.fn() } as any;
    db.select
      .mockImplementationOnce(() => queryChain([{ id: 'ch-1', posterFileId: null, viewCount: 7 }]))
      .mockImplementationOnce(() => queryChain([]))
      .mockImplementationOnce(() => queryChain([{ value: 3 }]));
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    const result = await service.findById('ch-1');

    expect(transaction).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.update).not.toHaveBeenCalled();
    expect(result).toMatchObject({ viewCount: 7, bookmarkCount: 3 });
  });

  it('attaches the resolved posterUrl and thumbnailUrl next to the challenge row', async () => {
    const files = createFilesStub({
      resolvePublicUrl: vi.fn().mockResolvedValue('https://cdn.example.com/uploads/poster.webp'),
      resolveThumbnailUrl: vi.fn().mockResolvedValue('https://cdn.example.com/uploads/thumb.webp'),
    });
    const service = createDetailService(
      [{ id: 'ch-1', posterFileId: 'file-poster', thumbnailFileId: 'file-thumb' }],
      files,
    );

    const result = await service.findById('ch-1');

    expect(result).toMatchObject({
      id: 'ch-1',
      posterUrl: 'https://cdn.example.com/uploads/poster.webp',
      thumbnailUrl: 'https://cdn.example.com/uploads/thumb.webp',
    });
    expect(files.resolvePublicUrl).toHaveBeenCalledWith('file-poster');
    expect(files.resolveThumbnailUrl).toHaveBeenCalledWith(
      expect.objectContaining({ posterFileId: 'file-poster', thumbnailFileId: 'file-thumb' }),
    );
  });

  it('attaches the organizing business name as organizer', async () => {
    const db = { select: vi.fn() } as any;
    db.select
      .mockImplementationOnce(() =>
        queryChain([{ id: 'ch-1', businessId: 'biz-1', posterFileId: null }]),
      )
      .mockImplementationOnce(() => queryChain([{ name: '세모기관' }]))
      .mockImplementationOnce(() => queryChain([{ value: 0 }]));
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    const result = await service.findById('ch-1');

    expect(result.organizer).toBe('세모기관');
  });

  it('falls back to a null posterUrl when the file is missing or not public-ready', async () => {
    const service = createDetailService([{ id: 'ch-1', posterFileId: null }], createFilesStub());

    const result = await service.findById('ch-1');

    expect(result.posterUrl).toBeNull();
  });
});

describe('ChallengesService.recordView', () => {
  it('records the view and bumps view_count in one transaction', async () => {
    const values = vi.fn().mockResolvedValue(undefined);
    const set = vi.fn();
    const transaction = viewTransactionStub({ values, set, viewCount: 8 });
    const db = {
      select: vi.fn(() => queryChain([{ id: 'ch-1', viewCount: 7 }])),
      transaction,
    } as any;
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    await expect(service.recordView('ch-1')).resolves.toEqual({ viewCount: 8 });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(values).toHaveBeenCalledWith({ challengeId: 'ch-1', userId: null });

    await expect(service.recordView('ch-1', 'user-1')).resolves.toEqual({ viewCount: 8 });
    expect(values).toHaveBeenLastCalledWith({ challengeId: 'ch-1', userId: 'user-1' });
    expect(set).toHaveBeenCalledWith({ viewCount: expect.anything() });
  });

  it('does not record a view for a non-public challenge', async () => {
    const transaction = vi.fn();
    const db = { select: vi.fn(() => queryChain([])), transaction } as any;
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);

    await expect(service.recordView('draft-id')).rejects.toThrow('챌린지를 찾을 수 없습니다.');
    expect(transaction).not.toHaveBeenCalled();
  });
});

/** recordView의 조회 기록 트랜잭션(insert challenge_views + view_count 증가) 스텁. */
function viewTransactionStub({
  values = vi.fn().mockResolvedValue(undefined),
  set = vi.fn(),
  viewCount = 1,
}: {
  values?: (...args: unknown[]) => unknown;
  set?: (patch: unknown) => void;
  viewCount?: number;
} = {}) {
  const tx = {
    insert: vi.fn(() => ({ values })),
    update: vi.fn(() => ({
      set: (patch: unknown) => {
        set(patch);
        return { where: () => ({ returning: vi.fn().mockResolvedValue([{ viewCount }]) }) };
      },
    })),
  };
  return vi.fn((fn: (t: typeof tx) => unknown) => fn(tx));
}

describe('ChallengesService.list sort=passRate', () => {
  function createPassRateService(opts: {
    candidates: ChallengeRow[];
    user?: { interests: string[]; onboardingSurvey?: unknown };
    applications?: { challengeId: string; total: number }[];
    bookmarks?: { challengeId: string; total: number }[];
  }) {
    const db = { select: vi.fn() } as any;
    db.select.mockReturnValueOnce(queryChain(opts.candidates));
    if (opts.user) db.select.mockReturnValueOnce(queryChain([opts.user]));
    db.select
      .mockReturnValueOnce(queryChain(opts.applications ?? []))
      .mockReturnValueOnce(queryChain(opts.bookmarks ?? []))
      // withCardStats: 팀 모집 수 → 북마크 수 집계.
      .mockReturnValue(queryChain([]));
    return { service: new ChallengesService(db, {} as any, createFilesStub() as any), db };
  }

  it('ranks every matching challenge so total is not capped', async () => {
    const candidates = Array.from({ length: 250 }, (_, index) =>
      challenge(`c-${index}`, 'AI/데이터', '2026-01-01'),
    );
    const { service } = createPassRateService({ candidates });

    const result = await service.list({ limit: 32, page: 8, sort: 'passRate' });

    expect('total' in result && result.total).toBe(250);
    expect(result.items).toHaveLength(26);
  });

  it('ranks interest-matching, less competitive challenges first and pages in memory', async () => {
    const { service } = createPassRateService({
      candidates: [
        challenge('crowded-match', 'AI/데이터', '2026-01-03'),
        challenge('quiet-other', '디자인', '2026-01-02'),
        challenge('quiet-match', 'AI/데이터', '2026-01-01'),
      ],
      user: { interests: ['데이터 · AI'] },
      applications: [{ challengeId: 'crowded-match', total: 30 }],
      bookmarks: [{ challengeId: 'crowded-match', total: 20 }],
    });

    const first = await service.list({ limit: 2, page: 1, sort: 'passRate', userId: 'user-1' });

    expect(first.items.map((item) => item.id)).toEqual(['quiet-match', 'crowded-match']);
    expect('total' in first && first.total).toBe(3);
    expect(first.nextCursor).toBeNull();
  });

  it('ranks by competition only for anonymous viewers', async () => {
    const { service, db } = createPassRateService({
      candidates: [
        challenge('crowded', 'AI/데이터', '2026-01-02'),
        challenge('quiet', 'AI/데이터', '2026-01-01'),
      ],
      applications: [{ challengeId: 'crowded', total: 5 }],
    });

    const result = await service.list({ limit: 10, sort: 'passRate' });

    expect(result.items.map((item) => item.id)).toEqual(['quiet', 'crowded']);
    // 후보 + 신청 + 북마크 + 카드 통계 2회 — 사용자 관심사 조회는 하지 않는다.
    expect(db.select).toHaveBeenCalledTimes(5);
  });

  it('rejects cursor pagination', async () => {
    const { service } = createPassRateService({ candidates: [] });
    await expect(service.list({ limit: 10, sort: 'passRate', cursor: 'x|y' })).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('ChallengesService.listRecentlyViewed', () => {
  function recentService(
    viewed: { challengeId: string; lastViewedAt: Date }[],
    cards: ChallengeRow[],
  ) {
    const limit = vi.fn().mockResolvedValue(viewed);
    const orderBy = vi.fn().mockReturnValue({ limit });
    const groupBy = vi.fn().mockReturnValue({ orderBy });
    const where = vi.fn().mockReturnValue({ groupBy });
    const innerJoin = vi.fn().mockReturnValue({ where });
    const db = { select: vi.fn() } as any;
    db.select
      .mockReturnValueOnce({ from: vi.fn().mockReturnValue({ innerJoin }) })
      .mockReturnValueOnce(queryChain(cards))
      .mockReturnValueOnce(queryChain([{ challengeId: 'b', total: 3 }]));
    const service = new ChallengesService(db, {} as any, createFilesStub() as any);
    return { service, db, where, limit };
  }

  it('returns challenges in last-viewed order with bookmark counts', async () => {
    const { service, limit } = recentService(
      [
        { challengeId: 'b', lastViewedAt: new Date('2026-12-02') },
        { challengeId: 'a', lastViewedAt: new Date('2026-12-01') },
      ],
      [challenge('a', 'IT/SW', '2026-01-01'), challenge('b', '디자인', '2026-01-02')],
    );

    const result = await service.listRecentlyViewed('user-1');

    expect(result.items.map((item) => [item.id, item.bookmarkCount])).toEqual([
      ['b', 3],
      ['a', 0],
    ]);
    expect(limit).toHaveBeenCalledWith(20);
  });

  it('filters by the viewer and public challenges only, clamping the limit', async () => {
    const { service, db, where, limit } = recentService([], []);

    const result = await service.listRecentlyViewed('user-1', 500);

    expect(result.items).toEqual([]);
    expect(limit).toHaveBeenCalledWith(40);
    // 조회 이력이 없으면 카드·북마크 조회를 하지 않는다.
    expect(db.select).toHaveBeenCalledTimes(1);
    const condition = where.mock.calls[0]![0];
    expect(collectSqlValues(condition)).toEqual(expect.arrayContaining(['user-1', 'public']));
  });
});
