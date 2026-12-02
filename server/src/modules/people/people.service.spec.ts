import { describe, expect, it, vi } from 'vitest';
vi.mock('../files/public-file-url.js', () => ({
  buildPublicFileUrl: vi.fn((file: { key: string }) => `https://cdn.test/${file.key}`),
}));

import { PeopleService } from './people.service.js';

function createDbStub(rows: unknown[], imageFiles: unknown[] = []) {
  const limit = vi.fn().mockResolvedValue(rows);
  const orderBy = vi.fn().mockReturnValue({ limit });
  const where = vi.fn().mockReturnValue({ orderBy });
  const from = vi.fn().mockReturnValue({ where });
  const filesWhere = vi.fn().mockResolvedValue(imageFiles);
  const select = vi
    .fn()
    .mockReturnValueOnce({ from })
    .mockReturnValue({ from: vi.fn().mockReturnValue({ where: filesWhere }) });
  return { db: { select }, where, orderBy, filesWhere };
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
      profileImageUrl: 'https://cdn.test/profiles/a.png',
      hasGithub: true,
      hasPortfolio: true,
      hasAwards: true,
    });
    expect(result[1]).toMatchObject({
      profileImageUrl: null,
      hasGithub: false,
      hasPortfolio: false,
      hasAwards: false,
    });
    expect(result[0]).not.toHaveProperty('externalLinks');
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

    expect(result[0]).toMatchObject({ hasPortfolio: false });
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
    stacks,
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
        row('b', ['React'], '부산'),
      ]);
    const rowsQuery = {
      from: () => ({ where: () => ({ orderBy: () => ({ limit: rowsLimit }) }) }),
    };
    const db = { select: vi.fn().mockReturnValueOnce(viewerQuery).mockReturnValueOnce(rowsQuery) };
    const service = new PeopleService(db as any);

    const result = await service.recommended('viewer', 2);

    expect(result.map((p) => p.id)).toEqual(['a', 'b']);
    // 내 프로필 기준 최대 점수 = 스택 2개 20 + 지역 5 = 25
    expect(result.map((p) => p.matchPercent)).toEqual([80, 60]);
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
    // 조건이 있으면 내 프로필을 조회하지 않는다(select 1회).
    const db = { select: vi.fn().mockReturnValueOnce(rowsQuery) };
    const service = new PeopleService(db as any);

    const result = await service.recommended('viewer', 10, {
      position: '디자이너',
      stack: 'Figma',
      region: '부산,대구',
    });

    expect(result.map((p) => p.id)).toEqual(['pos', 'stack', 'region']);
    // 최대 점수 = 포지션 20 + 스택 10 + 지역 5 = 35
    expect(result.map((p) => p.matchPercent)).toEqual([57, 43, 14]);
    expect(db.select).toHaveBeenCalledTimes(1);
  });
});
