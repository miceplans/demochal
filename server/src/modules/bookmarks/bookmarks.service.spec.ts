import { describe, expect, it, vi } from 'vitest';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { NotFoundException } from '@nestjs/common';
import { bookmarks, challenges, teams, users } from '../../db/schema.js';
import { BookmarksService } from './bookmarks.service.js';

function listChain(rows: unknown[]) {
  const orderBy = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ orderBy });
  const innerJoin = vi.fn().mockReturnValue({ where });
  const from = vi.fn().mockReturnValue({ innerJoin });
  return { from, orderBy };
}

function createDbStub() {
  return {
    select: vi.fn(),
    insert: vi.fn(),
    delete: vi.fn(),
  } as any;
}

function countChain(rows: unknown[]) {
  const groupBy = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ groupBy });
  return { from: vi.fn().mockReturnValue({ where }), where };
}

const challengeRows = [
  {
    challenge: {
      id: 'challenge-1',
      title: 'AI 챌린지',
      posterFileId: 'file-1',
      thumbnailFileId: 'file-t',
    },
  },
];
const filesStub = () =>
  ({
    resolvePublicUrls: vi.fn().mockResolvedValue(new Map([['file-1', 'https://cdn/p.webp']])),
    resolveThumbnailUrls: vi.fn().mockResolvedValue(['https://cdn/t.webp']),
  }) as any;

describe('BookmarksService', () => {
  it('list maps sort=deadline to endDate ascending and returns challenge rows', async () => {
    const db = createDbStub();
    const chain = listChain(challengeRows);
    const teamChain = countChain([{ challengeId: 'challenge-1', total: 2 }]);
    db.select
      .mockReturnValueOnce(chain)
      .mockReturnValueOnce(countChain([{ challengeId: 'challenge-1', total: '7' }]))
      .mockReturnValueOnce(teamChain);
    const service = new BookmarksService(db, filesStub());

    const result = await service.list('user-1', 'deadline');

    expect(chain.orderBy).toHaveBeenCalledWith(asc(challenges.endDate));
    expect(result).toEqual([
      {
        id: 'challenge-1',
        title: 'AI 챌린지',
        posterFileId: 'file-1',
        thumbnailFileId: 'file-t',
        posterUrl: 'https://cdn/p.webp',
        thumbnailUrl: 'https://cdn/t.webp',
        bookmarkCount: 7,
        teamCount: 2,
      },
    ]);
    expect(teamChain.where).toHaveBeenCalledWith(
      and(inArray(teams.challengeId, ['challenge-1']), eq(teams.status, 'recruiting')),
    );
  });

  it('list fills zero counts for challenges without aggregates', async () => {
    const db = createDbStub();
    db.select.mockReturnValueOnce(listChain(challengeRows)).mockReturnValue(countChain([]));

    const result = await new BookmarksService(db, filesStub()).list('user-1');

    expect(result[0]).toMatchObject({ bookmarkCount: 0, teamCount: 0 });
  });

  it('list skips the count queries when there are no bookmarks', async () => {
    const db = createDbStub();
    db.select.mockReturnValueOnce(listChain([]));

    expect(await new BookmarksService(db, filesStub()).list('user-1')).toEqual([]);
    expect(db.select).toHaveBeenCalledTimes(1);
  });

  it('list maps sort=latest to bookmark createdAt descending', async () => {
    const db = createDbStub();
    const chain = listChain(challengeRows);
    db.select.mockReturnValueOnce(chain).mockReturnValue(countChain([]));
    const service = new BookmarksService(db, filesStub());

    await service.list('user-1', 'latest');

    expect(chain.orderBy).toHaveBeenCalledWith(desc(bookmarks.createdAt));
  });

  it('list maps sort=popular to challenge viewCount descending', async () => {
    const db = createDbStub();
    const chain = listChain(challengeRows);
    db.select.mockReturnValueOnce(chain).mockReturnValue(countChain([]));
    const service = new BookmarksService(db, filesStub());

    await service.list('user-1', 'popular');

    expect(chain.orderBy).toHaveBeenCalledWith(desc(challenges.viewCount));
  });

  it('toggle(true) inserts with onConflictDoNothing on the unique pair', async () => {
    const db = createDbStub();
    const onConflictDoNothing = vi.fn().mockResolvedValue(undefined);
    const values = vi.fn().mockReturnValue({ onConflictDoNothing });
    db.insert = vi.fn().mockReturnValue({ values });
    const service = new BookmarksService(db, filesStub());

    const result = await service.toggle('user-1', 'challenge-1', true);

    expect(values).toHaveBeenCalledWith({ userId: 'user-1', challengeId: 'challenge-1' });
    expect(onConflictDoNothing).toHaveBeenCalledWith({
      target: [bookmarks.userId, bookmarks.challengeId],
    });
    expect(result).toEqual({ bookmarked: true });
  });

  it('toggle(false) deletes the bookmark row', async () => {
    const db = createDbStub();
    const where = vi.fn().mockResolvedValue(undefined);
    db.delete = vi.fn().mockReturnValue({ where });
    const service = new BookmarksService(db, filesStub());

    const result = await service.toggle('user-1', 'challenge-1', false);

    expect(where).toHaveBeenCalled();
    expect(result).toEqual({ bookmarked: false });
  });
});

describe('BookmarksService.bookmarkStats', () => {
  function statsDbStub({
    challenge = [{ id: 'challenge-1' }] as unknown[],
    viewer = [{ interests: ['개발'] }] as unknown[],
    rows = [] as unknown[],
  } = {}) {
    const challengeWhere = vi.fn().mockResolvedValue(challenge);
    const viewerWhere = vi.fn().mockResolvedValue(viewer);
    const statsWhere = vi.fn().mockResolvedValue(rows);
    const select = vi
      .fn()
      .mockReturnValueOnce({ from: vi.fn().mockReturnValue({ where: challengeWhere }) })
      .mockReturnValueOnce({ from: vi.fn().mockReturnValue({ where: viewerWhere }) })
      .mockReturnValue({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({ where: statsWhere }),
        }),
      });
    return { db: { select } as any, challengeWhere, viewerWhere, statsWhere };
  }

  const statRow = (overrides: Record<string, unknown> = {}) => ({
    position: null,
    region: null,
    interests: [],
    stacks: [],
    ...overrides,
  });

  it('없는 챌린지면 NotFoundException을 던진다', async () => {
    const { db } = statsDbStub({ challenge: [] });
    const service = new BookmarksService(db, filesStub());

    await expect(service.bookmarkStats('nope', 'viewer-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('집계 대상에서 탈퇴·정지·비일반 사용자를 제외하는 조건으로 조회한다', async () => {
    const { db, statsWhere } = statsDbStub();
    const service = new BookmarksService(db, filesStub());

    await service.bookmarkStats('challenge-1', 'viewer-1');

    expect(statsWhere).toHaveBeenCalledWith(
      and(
        eq(bookmarks.challengeId, 'challenge-1'),
        isNull(users.withdrawnAt),
        eq(users.suspended, false),
        eq(users.role, 'user'),
      ),
    );
  });

  it('조회자가 관심분야를 설정하지 않았으면 unlocked=false이고 stats는 null이다', async () => {
    const rows = Array.from({ length: 6 }, () => statRow({ interests: ['개발'] }));
    const { db } = statsDbStub({ viewer: [{ interests: [] }], rows });
    const service = new BookmarksService(db, filesStub());

    const result = await service.bookmarkStats('challenge-1', 'viewer-1');

    expect(result).toEqual({ total: 6, unlocked: false, stats: null });
  });

  it('unlocked여도 스크랩이 최소 인원(5명) 미만이면 stats는 null이다', async () => {
    const rows = Array.from({ length: 4 }, () => statRow({ interests: ['개발'] }));
    const { db } = statsDbStub({ rows });
    const service = new BookmarksService(db, filesStub());

    const result = await service.bookmarkStats('challenge-1', 'viewer-1');

    expect(result).toEqual({ total: 4, unlocked: true, stats: null });
  });

  it('스크랩이 없으면 total 0에 stats는 null이다', async () => {
    const { db } = statsDbStub({ rows: [] });
    const service = new BookmarksService(db, filesStub());

    const result = await service.bookmarkStats('challenge-1', 'viewer-1');

    expect(result).toEqual({ total: 0, unlocked: true, stats: null });
  });

  it('스크랩이 정확히 최소 인원(5명)이면 stats를 공개한다', async () => {
    const rows = Array.from({ length: 5 }, () => statRow({ interests: ['개발'] }));
    const { db } = statsDbStub({ rows });
    const service = new BookmarksService(db, filesStub());

    const result = await service.bookmarkStats('challenge-1', 'viewer-1');

    expect(result.total).toBe(5);
    expect(result.stats).not.toBeNull();
  });

  it('unlocked + 최소 인원 이상이면 분포별 상위 5개를 인원수 내림차순으로 반환한다', async () => {
    const rows = [
      statRow({
        interests: ['개발', '디자인'],
        stacks: ['React'],
        position: '프론트엔드',
        region: '서울',
      }),
      statRow({ interests: ['개발'], stacks: ['React', 'NestJS'], position: '프론트엔드' }),
      statRow({ interests: ['개발'], stacks: ['React'], region: '서울' }),
      statRow({ interests: ['기획'], stacks: ['Figma'], position: '  ', region: null }),
      statRow({ interests: ['데이터'], stacks: [], position: null, region: '부산' }),
      statRow({ interests: ['마케팅'], stacks: null, position: '백엔드', region: '부산' }),
    ];
    const { db } = statsDbStub({ rows });
    const service = new BookmarksService(db, filesStub());

    const result = await service.bookmarkStats('challenge-1', 'viewer-1');

    expect(result.total).toBe(6);
    expect(result.unlocked).toBe(true);
    expect(result.stats).toEqual({
      interests: [
        { label: '개발', count: 3 },
        { label: '기획', count: 1 },
        { label: '데이터', count: 1 },
        { label: '디자인', count: 1 },
        { label: '마케팅', count: 1 },
      ],
      stacks: [
        { label: 'React', count: 3 },
        { label: 'Figma', count: 1 },
        { label: 'NestJS', count: 1 },
      ],
      positions: [
        { label: '프론트엔드', count: 2 },
        { label: '백엔드', count: 1 },
      ],
      regions: [
        { label: '부산', count: 2 },
        { label: '서울', count: 2 },
      ],
    });
  });

  it('분포가 5개를 넘으면 인원수 상위 5개만 남긴다', async () => {
    const labels = ['가', '나', '다', '라', '마', '바'];
    const rows = [
      ...labels.map((label) => statRow({ interests: [label] })),
      ...labels.slice(1).map((label) => statRow({ interests: [label] })),
    ];
    const { db } = statsDbStub({ rows });
    const service = new BookmarksService(db, filesStub());

    const result = await service.bookmarkStats('challenge-1', 'viewer-1');

    expect(result.stats?.interests).toEqual([
      { label: '나', count: 2 },
      { label: '다', count: 2 },
      { label: '라', count: 2 },
      { label: '마', count: 2 },
      { label: '바', count: 2 },
    ]);
  });
});
