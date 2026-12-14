import { describe, expect, it, vi } from 'vitest';
vi.mock('../files/public-file-url.js', () => ({
  buildPublicFileUrl: vi.fn((file: { key: string }) => `https://cdn.test/${file.key}`),
}));

import { users } from '../../db/schema.js';
import { PeopleService } from './people.service.js';

function createDbStub(
  rows: unknown[],
  imageFiles: unknown[] = [],
  connectedRows: { userId: string }[] = [],
) {
  const limit = vi.fn().mockResolvedValue(rows);
  const orderBy = vi.fn().mockReturnValue({ limit });
  const where = vi.fn().mockReturnValue({ orderBy });
  const from = vi.fn().mockReturnValue({ where });
  const filesWhere = vi.fn().mockResolvedValue(imageFiles);
  const connectedWhere = vi.fn().mockResolvedValue(connectedRows);
  const select = vi.fn().mockReturnValueOnce({ from });
  // toCards: 프로필 사진(files) 조회는 사진이 있을 때만, 내 팀 지원·초대 조회는 항상 나간다.
  if ((rows as { profileImageFileId?: string | null }[]).some((row) => row.profileImageFileId)) {
    select.mockReturnValueOnce({ from: vi.fn().mockReturnValue({ where: filesWhere }) });
  }
  select.mockReturnValue({ from: vi.fn().mockReturnValue({ where: connectedWhere }) });
  return { db: { select }, where, orderBy, filesWhere, connectedWhere };
}

describe('PeopleService.list', () => {
  it('maps profile links to badge flags without exposing the links themselves', async () => {
    const { db } = createDbStub(
      [
        {
          id: 'u1',
          name: '황지영',
          position: '프론트엔드',
          region: '부산',
          stacks: ['React'],
          badges: ['수상경력', '자격증'],
          externalLinks: [
            { label: 'GitHub', url: 'https://github.com/x' },
            { label: '블로그', url: 'https://blog.example/x', portfolioBadge: 'approved' },
          ],
          awardHistory: [{ title: '장려상' }],
          profileImageFileId: 'f1',
        },
        {
          id: 'u2',
          name: '김민수',
          position: null,
          region: null,
          stacks: [],
          externalLinks: [],
          awardHistory: [],
          profileImageFileId: null,
        },
      ],
      [{ id: 'f1', key: 'profiles/a.png' }],
    );
    const service = new PeopleService(db as any);

    const result = await service.list({}, 'viewer');

    expect(result[0]).toEqual({
      id: 'u1',
      name: '황지영',
      position: '프론트엔드',
      region: '부산',
      stacks: ['React'],
      badges: ['수상경력', '자격증'],
      profileImageUrl: 'https://cdn.test/profiles/a.png',
      hasGithub: true,
      hasPortfolio: true,
      hasAwards: true,
      connectedToMyTeam: false,
    });
    expect(result[1]).toMatchObject({
      profileImageUrl: null,
      hasGithub: false,
      hasPortfolio: false,
      hasAwards: false,
    });
    expect(result[0]).not.toHaveProperty('externalLinks');
  });

  it('marks people who already applied to or were invited by my teams', async () => {
    const person = (id: string) => ({
      id,
      name: id,
      position: null,
      region: null,
      stacks: [],
      badges: [],
      externalLinks: [],
      awardHistory: [],
      profileImageFileId: null,
    });
    const { db, connectedWhere } = createDbStub(
      [person('applied'), person('stranger')],
      [],
      [{ userId: 'applied' }],
    );
    const service = new PeopleService(db as any);

    const result = await service.list({}, 'viewer');

    expect(result.map((p) => [p.id, p.connectedToMyTeam])).toEqual([
      ['applied', true],
      ['stranger', false],
    ]);
    expect(connectedWhere).toHaveBeenCalledTimes(1);
  });

  it('does not grant the portfolio badge for links that did not request it', async () => {
    const { db } = createDbStub(
      [
        {
          id: 'u3',
          name: '이서연',
          position: null,
          region: null,
          stacks: [],
          badges: [],
          externalLinks: [
            { label: '블로그', url: 'https://blog.example/y' },
            { label: '노션', url: 'https://notion.example/y', portfolioBadge: 'pending' },
          ],
          awardHistory: [],
          profileImageFileId: null,
        },
      ],
      [],
    );
    const service = new PeopleService(db as any);

    const result = await service.list({}, 'viewer');

    expect(result[0]).toMatchObject({ hasPortfolio: false, badges: [] });
  });

  it('applies filters and sort without throwing for empty and comma lists', async () => {
    const { db, where, orderBy } = createDbStub([]);
    const service = new PeopleService(db as any);

    await expect(
      service.list(
        { q: '100%_', sort: 'name', position: 'a, b', region: '', stack: 'React,Go' },
        'v',
      ),
    ).resolves.toEqual([]);
    expect(where).toHaveBeenCalledTimes(1);
    expect(orderBy).toHaveBeenCalledTimes(1);
  });
});

describe('PeopleService.recommended', () => {
  const row = (id: string, stacks: string[], region: string | null = null) => ({
    id,
    name: id,
    position: null,
    region,
    occupation: null,
    stacks,
    badges: [],
    externalLinks: [],
    awardHistory: [],
    profileImageFileId: null,
  });

  it('ranks people sharing the viewer stacks/region first and honors the limit', async () => {
    const viewerLimit = vi
      .fn()
      .mockResolvedValue([{ stacks: ['React', 'Python'], region: '부산' }]);
    const viewerQuery = { from: () => ({ where: () => ({ limit: viewerLimit }) }) };
    const rowsLimit = vi
      .fn()
      .mockResolvedValue([
        row('c', ['Go']),
        row('a', ['react', 'python']),
        { ...row('b', ['React'], '부산'), badges: ['자격증'] },
      ]);
    const rowsQuery = {
      from: () => ({ where: () => ({ orderBy: () => ({ limit: rowsLimit }) }) }),
    };
    const connectedQuery = { from: () => ({ where: () => Promise.resolve([]) }) };
    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(viewerQuery)
        .mockReturnValueOnce(rowsQuery)
        .mockReturnValueOnce(connectedQuery),
    };
    const service = new PeopleService(db as any);

    const result = await service.recommended('viewer', 2);

    expect(result.map((p) => p.id)).toEqual(['a', 'b']);
    expect(result[1]?.badges).toEqual(['자격증']);
  });

  it('ranks by requested position/stack/region and drops non-matching people', async () => {
    const rowsLimit = vi
      .fn()
      .mockResolvedValue([
        row('none', ['Go'], '서울'),
        { ...row('pos', [], null), position: '디자이너' },
        row('stack', ['figma'], '부산'),
        row('region', [], '부산'),
      ]);
    const rowsQuery = {
      from: () => ({ where: () => ({ orderBy: () => ({ limit: rowsLimit }) }) }),
    };
    const connectedQuery = { from: () => ({ where: () => Promise.resolve([]) }) };
    // 조건이 있으면 내 프로필을 조회하지 않는다(목록 + 내 팀 연결 여부 = select 2회).
    const db = {
      select: vi.fn().mockReturnValueOnce(rowsQuery).mockReturnValueOnce(connectedQuery),
    };
    const service = new PeopleService(db as any);

    const result = await service.recommended('viewer', 10, {
      position: '디자이너',
      stack: 'Figma',
      region: '부산,대구',
    });

    expect(result.map((p) => p.id)).toEqual(['pos', 'stack', 'region']);
    expect(db.select).toHaveBeenCalledTimes(2);
  });

  it('scores requested occupations and keeps only people with every required badge', async () => {
    const rowsLimit = vi.fn().mockResolvedValue([
      { ...row('student', []), occupation: '대학생' },
      { ...row('awarded', []), occupation: '대학생', awardHistory: [{ title: '대상' }] },
      { ...row('worker', []), occupation: '직장인', awardHistory: [{ title: '대상' }] },
    ]);
    const rowsQuery = {
      from: () => ({ where: () => ({ orderBy: () => ({ limit: rowsLimit }) }) }),
    };
    const connectedQuery = { from: () => ({ where: () => Promise.resolve([]) }) };
    const db = {
      select: vi.fn().mockReturnValueOnce(rowsQuery).mockReturnValueOnce(connectedQuery),
    };
    const service = new PeopleService(db as any);

    const result = await service.recommended('viewer', 10, {
      occupation: '대학생',
      badge: 'awards',
    });

    expect(result.map((p) => p.id)).toEqual(['awarded']);
    expect(result[0]?.occupation).toBe('대학생');
  });
});

// where 조건(drizzle SQL 트리)이 특정 컬럼을 참조하는지 확인한다.
function referencesColumn(node: any, column: unknown, seen = new Set<unknown>()): boolean {
  if (node === column) return true;
  if (!node || typeof node !== 'object' || seen.has(node)) return false;
  seen.add(node);
  if (Array.isArray(node)) return node.some((chunk) => referencesColumn(chunk, column, seen));
  return Array.isArray(node.queryChunks) && referencesColumn(node.queryChunks, column, seen);
}

describe('PeopleService 프로필 비공개', () => {
  it('팀원 찾기 목록에서 프로필 비공개 사용자를 제외한다', async () => {
    const { db, where } = createDbStub([]);
    const service = new PeopleService(db as any);

    await service.list({}, 'viewer');

    expect(referencesColumn(where.mock.calls[0]![0], users.profilePrivate)).toBe(true);
  });

  it('팀원 추천 후보에서도 프로필 비공개 사용자를 제외한다', async () => {
    const viewerWhere = vi.fn().mockReturnValue({
      limit: vi.fn().mockResolvedValue([{ stacks: [], region: null }]),
    });
    const candidateLimit = vi.fn().mockResolvedValue([]);
    const candidateWhere = vi.fn().mockReturnValue({
      orderBy: vi.fn().mockReturnValue({ limit: candidateLimit }),
    });
    const select = vi
      .fn()
      .mockReturnValueOnce({ from: vi.fn().mockReturnValue({ where: viewerWhere }) })
      .mockReturnValueOnce({ from: vi.fn().mockReturnValue({ where: candidateWhere }) })
      .mockReturnValue({ from: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }) });
    const service = new PeopleService({ select } as any);

    await service.recommended('viewer');

    expect(referencesColumn(candidateWhere.mock.calls[0]![0], users.profilePrivate)).toBe(true);
  });
});
