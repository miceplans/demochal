import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/jwt-auth.guard.js';
import { teamMembers, teams } from '../../db/schema.js';
import { TeamsService } from './teams.service.js';

function createNotificationsStub() {
  return { create: vi.fn().mockResolvedValue({ id: 'notification-1' }) };
}

// 파일 URL 해결은 FilesService 책임 — 팀 서비스 스펙에서는 고정 맵을 돌려주는 스텁으로 둔다.
function createFilesStub(urls: Record<string, string | null> = {}) {
  return {
    resolvePublicUrl: vi.fn(async (id: string | null | undefined) =>
      id ? (urls[id] ?? null) : null,
    ),
    resolvePublicUrls: vi.fn(async (ids: (string | null | undefined)[]) => {
      return new Map(
        ids.filter((id): id is string => Boolean(id)).map((id) => [id, urls[id] ?? null]),
      );
    }),
    resolveThumbnailUrl: vi.fn(async ({ thumbnailFileId }: { thumbnailFileId: string | null }) =>
      thumbnailFileId ? (urls[thumbnailFileId] ?? null) : null,
    ),
    resolveThumbnailUrls: vi.fn(async (items: { thumbnailFileId: string | null }[]) =>
      items.map(({ thumbnailFileId }) =>
        thumbnailFileId ? (urls[thumbnailFileId] ?? null) : null,
      ),
    ),
  };
}

function selectChain(rows: unknown[]) {
  const limit = vi.fn().mockResolvedValue(rows);
  const orderBy = vi.fn().mockResolvedValue(rows);
  // `.where()` is awaited directly on join queries and chained into
  // `.limit()`/`.orderBy()` on others; a real promise carrying the chain
  // props satisfies both shapes.
  const whereResult = Object.assign(Promise.resolve(rows), { limit, orderBy });
  const where = vi.fn().mockReturnValue(whereResult);
  const joinTarget: { where: unknown; innerJoin: unknown; orderBy: unknown } = {
    where,
    innerJoin: undefined,
    orderBy,
  };
  joinTarget.innerJoin = vi.fn().mockReturnValue(joinTarget);
  const from = vi.fn().mockReturnValue({ where, orderBy, innerJoin: joinTarget.innerJoin });
  return { from };
}

function createDbStub() {
  const db: any = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(db)),
  };
  return db;
}

const leader: AuthenticatedUser = {
  id: 'user-leader',
  email: 'l@x.com',
  name: 'Leader',
  role: 'user',
};
const applicant: AuthenticatedUser = {
  id: 'user-applicant',
  email: 'a@x.com',
  name: 'Applicant',
  role: 'user',
};

const createDto = {
  challengeId: 'challenge-1',
  title: 'AI 해커톤 팀',
  myRole: '기획',
  region: '서울',
};

describe('TeamsService', () => {
  it('list filters by challenge, region, title/introduction substring, and open role slot', async () => {
    const rows = [
      {
        id: 'team-1',
        challengeId: 'challenge-1',
        title: 'AI 해커톤 팀',
        introduction: null,
        region: '서울',
        openRoles: [{ role: '개발', count: 2 }],
      },
      {
        id: 'team-2',
        challengeId: 'challenge-1',
        title: 'Design Sprint',
        introduction: null,
        region: '부산',
        openRoles: [{ role: '디자인', count: 1 }],
      },
      {
        id: 'team-3',
        challengeId: 'challenge-2',
        title: 'ai 스터디',
        introduction: null,
        region: '서울',
        openRoles: null,
      },
      {
        id: 'team-4',
        challengeId: 'challenge-1',
        title: 'Leader의 팀',
        introduction: '공공데이터 해커톤 같이 나가요',
        region: '서울',
        openRoles: [{ role: '개발', count: 1 }],
      },
    ].map((team) => ({ team, challengeTitle: '2026 AI 챌린지', leaderName: 'Leader' }));
    const db = createDbStub();
    db.select.mockReturnValueOnce(selectChain(rows)).mockReturnValueOnce(
      selectChain([
        { teamId: 'team-1', role: '기획' },
        { teamId: 'team-4', role: null },
      ]),
    );
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    const result = await service.list({
      challengeId: 'challenge-1',
      region: '서울',
      q: '해커톤',
      role: '개발',
    });

    expect(result.map((team) => team.id)).toEqual(['team-1', 'team-4']);
    expect(result[0]).toMatchObject({
      challengeTitle: '2026 AI 챌린지',
      leaderName: 'Leader',
      filledRoles: ['기획'],
    });
    expect(result[1]?.filledRoles).toEqual([]);
  });

  it('list resolves challengePosterUrl through the files service', async () => {
    const rows = [
      {
        team: { id: 'team-1', challengeId: 'challenge-1', region: '서울' },
        challengeTitle: '2026 AI 챌린지',
        challengePosterFileId: 'file-poster-1',
        leaderName: 'Leader',
      },
      {
        team: { id: 'team-2', challengeId: 'challenge-2', region: '서울' },
        challengeTitle: '포스터 없는 챌린지',
        challengePosterFileId: null,
        leaderName: 'Leader',
      },
    ];
    const db = createDbStub();
    db.select.mockReturnValueOnce(selectChain(rows)).mockReturnValueOnce(selectChain([]));
    const files = createFilesStub({
      'file-poster-1': 'https://cdn.example.com/uploads/poster.webp',
    });
    const service = new TeamsService(db, createNotificationsStub() as any, files as any);

    const result = await service.list({});

    expect(result[0]?.challengePosterUrl).toBe('https://cdn.example.com/uploads/poster.webp');
    expect(result[1]?.challengePosterUrl).toBeNull();
  });

  it('list accepts comma-separated regions and roles (OR)', async () => {
    const rows = [
      { id: 'team-1', region: '서울', openRoles: [{ role: '개발', count: 1 }] },
      { id: 'team-2', region: '부산', openRoles: [{ role: '디자인', count: 1 }] },
      { id: 'team-3', region: '제주', openRoles: [{ role: '개발', count: 1 }] },
      { id: 'team-4', region: '서울', openRoles: [{ role: '기획', count: 1 }] },
    ].map((team) => ({
      team: { challengeId: 'c', title: 't', introduction: null, ...team },
      challengeTitle: 'c',
      leaderName: 'Leader',
    }));
    const db = createDbStub();
    db.select.mockReturnValueOnce(selectChain(rows)).mockReturnValueOnce(selectChain([]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    const result = await service.list({ region: '서울,부산', role: '개발,디자인' });

    expect(result.map((team) => team.id)).toEqual(['team-1', 'team-2']);
  });

  it('list skips the member query when nothing matches', async () => {
    const db = createDbStub();
    db.select.mockReturnValueOnce(selectChain([]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.list({})).resolves.toEqual([]);
    expect(db.select).toHaveBeenCalledTimes(1);
  });

  it('create throws 404 when the challenge does not exist', async () => {
    const db = createDbStub();
    db.select.mockReturnValue(selectChain([]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.create(createDto as any, leader)).rejects.toThrow(NotFoundException);
  });

  it('create inserts the team and an accepted member row for the leader', async () => {
    const teamRow = { id: 'team-1', ...createDto, leaderUserId: leader.id, status: 'recruiting' };
    const db = createDbStub();
    db.select.mockReturnValue(selectChain([{ id: 'challenge-1' }]));
    const teamValues = vi.fn().mockReturnValue({ returning: vi.fn().mockResolvedValue([teamRow]) });
    const memberValues = vi.fn().mockResolvedValue(undefined);
    db.insert = vi
      .fn()
      .mockReturnValueOnce({ values: teamValues })
      .mockReturnValueOnce({ values: memberValues });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);

    const result = await service.create(createDto as any, leader);

    expect(teamValues).toHaveBeenCalledWith(
      expect.objectContaining({
        leaderUserId: leader.id,
        title: 'AI 해커톤 팀',
        leaderRole: '기획',
        status: 'recruiting',
        openRoles: [],
      }),
    );
    expect(memberValues).toHaveBeenCalledWith({
      teamId: 'team-1',
      userId: leader.id,
      role: '기획',
      status: 'accepted',
    });
    expect(notifications.create).toHaveBeenCalledWith(
      leader.id,
      'team.created',
      { teamId: 'team-1', challengeId: 'challenge-1', title: 'AI 해커톤 팀' },
      db,
    );
    expect(result).toEqual(teamRow);
  });

  it('create stores the survey fields and defaults the title to the leader name', async () => {
    const db = createDbStub();
    db.select.mockReturnValue(selectChain([{ id: 'challenge-1' }]));
    const teamValues = vi
      .fn()
      .mockReturnValue({ returning: vi.fn().mockResolvedValue([{ id: 'team-1' }]) });
    db.insert = vi
      .fn()
      .mockReturnValueOnce({ values: teamValues })
      .mockReturnValueOnce({ values: vi.fn().mockResolvedValue(undefined) });
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await service.create(
      {
        challengeId: 'challenge-1',
        title: '  ',
        myRole: '프론트엔드',
        introduction: '다정한 팀입니다',
        preferred: '팔로워 성향',
        etc: '없음',
      } as any,
      leader,
    );

    expect(teamValues).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Leader의 팀',
        introduction: '다정한 팀입니다',
        preferred: '팔로워 성향',
        etc: '없음',
      }),
    );
  });

  it('findById joins challenge title, leader name, and members', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(
        selectChain([
          {
            team: { id: 'team-1', title: 'AI 해커톤 팀', leaderUserId: leader.id },
            challengeTitle: '2026 AI 챌린지',
            challengePosterFileId: 'file-poster-1',
            challengeVisibility: 'public',
            leaderName: 'Leader',
          },
        ]),
      )
      .mockReturnValueOnce(
        selectChain([
          { id: 'member-1', userId: leader.id, name: 'Leader', role: '기획', status: 'accepted' },
        ]),
      );
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub({ 'file-poster-1': 'https://cdn.example.com/uploads/poster.webp' }) as any,
    );

    const result = await service.findById('team-1');

    expect(result.challengeTitle).toBe('2026 AI 챌린지');
    expect(result.challengePosterFileId).toBe('file-poster-1');
    expect(result.challengePosterUrl).toBe('https://cdn.example.com/uploads/poster.webp');
    expect(result.leaderName).toBe('Leader');
    expect(result.members).toHaveLength(1);
    expect(result.members[0]).toMatchObject({ userId: leader.id, status: 'accepted' });
  });

  describe('findById access control', () => {
    const admin: AuthenticatedUser = {
      id: 'admin-1',
      email: 'a@x.com',
      name: 'Admin',
      role: 'admin',
    };
    const stranger: AuthenticatedUser = {
      id: 'user-x',
      email: 'x@x.com',
      name: 'Stranger',
      role: 'user',
    };
    const acceptedMember: AuthenticatedUser = {
      id: 'user-member',
      email: 'm@x.com',
      name: 'Member',
      role: 'user',
    };
    const roster = [
      { id: 'member-1', userId: leader.id, name: 'Leader', role: '기획', status: 'accepted' },
      {
        id: 'member-2',
        userId: acceptedMember.id,
        name: 'Member',
        role: '개발',
        status: 'accepted',
      },
      {
        id: 'member-3',
        userId: applicant.id,
        name: 'Applicant',
        role: '디자인',
        status: 'pending',
      },
    ];

    function teamRow(visibility: string) {
      return {
        team: { id: 'team-1', title: 'AI 해커톤 팀', leaderUserId: leader.id },
        challengeTitle: '2026 AI 챌린지',
        challengePosterFileId: null,
        challengeVisibility: visibility,
        leaderName: 'Leader',
      };
    }

    function createFindByIdService(visibility: string, members: unknown[]) {
      const db = createDbStub();
      db.select
        .mockReturnValueOnce(selectChain([teamRow(visibility)]))
        .mockReturnValueOnce(selectChain(members));
      return new TeamsService(db, createNotificationsStub() as any, createFilesStub() as any);
    }

    it('hides a non-public challenge team from anonymous callers (404)', async () => {
      const service = createFindByIdService('private', roster);
      await expect(service.findById('team-1')).rejects.toThrow(NotFoundException);
    });

    it('hides a non-public challenge team from users outside the team (404)', async () => {
      const service = createFindByIdService('private', roster);
      await expect(service.findById('team-1', stranger)).rejects.toThrow(NotFoundException);
    });

    it('shows a non-public challenge team to its pending applicant with their own row', async () => {
      const service = createFindByIdService('private', roster);
      const result = await service.findById('team-1', applicant);
      expect(result.members).toHaveLength(3);
    });

    it('shows a non-public challenge team to the leader', async () => {
      const service = createFindByIdService('private', roster);
      const result = await service.findById('team-1', leader);
      expect(result.members).toHaveLength(3);
    });

    it('shows a non-public challenge team to an admin', async () => {
      const service = createFindByIdService('private', roster);
      await expect(service.findById('team-1', admin)).resolves.toBeDefined();
    });

    it('excludes pending applicants from the public response of a public team', async () => {
      const service = createFindByIdService('public', roster);
      const result = await service.findById('team-1', stranger);
      expect(result.members.map((member: { status: string }) => member.status)).toEqual([
        'accepted',
        'accepted',
      ]);
      expect(
        result.members.some((member: { userId: string }) => member.userId === applicant.id),
      ).toBe(false);
    });

    it('serves anonymous callers the accepted members of a public team', async () => {
      const service = createFindByIdService('public', roster);
      const result = await service.findById('team-1');
      expect(result.members).toHaveLength(2);
    });

    it('includes pending applicants for the leader and accepted members', async () => {
      const leaderService = createFindByIdService('public', roster);
      await expect(leaderService.findById('team-1', leader)).resolves.toMatchObject({
        members: expect.arrayContaining([expect.objectContaining({ status: 'pending' })]),
      });
      const memberService = createFindByIdService('public', roster);
      await expect(memberService.findById('team-1', acceptedMember)).resolves.toMatchObject({
        members: expect.arrayContaining([expect.objectContaining({ status: 'pending' })]),
      });
    });

    it('serves formAnswers only to the leader and admin', async () => {
      // 지원서 답변은 개인 데이터 — pending 지원자의 답변이 들어 있는 로스터로 가시성을 검증한다.
      const answer = {
        questionId: 'q1',
        title: '포트폴리오',
        type: 'short',
        value: 'https://a.dev',
      };
      const rosterWithAnswers = roster.map((member) =>
        member.id === 'member-3' ? { ...member, formAnswers: [answer] } : member,
      );

      // 익명·외부인 응답에는 pending 명단이 빠지고, 노출된 멤버에도 formAnswers 키가 없다.
      for (const viewer of [undefined, stranger] as const) {
        const service = createFindByIdService('public', rosterWithAnswers);
        const result = await service.findById('team-1', viewer);
        expect(result.members).toHaveLength(2);
        for (const member of result.members) expect(member).not.toHaveProperty('formAnswers');
      }

      // 팀원(비리더)은 pending 명단을 보지만 지원서 답변은 볼 수 없다.
      const memberService = createFindByIdService('public', rosterWithAnswers);
      const memberView = await memberService.findById('team-1', acceptedMember);
      const applicantRow = memberView.members.find(
        (member: { id?: string }) => member.id === 'member-3',
      );
      expect(applicantRow).toBeDefined();
      expect(applicantRow).not.toHaveProperty('formAnswers');

      // 리더·관리자 응답에는 저장된 답변 스냅샷이 포함된다.
      for (const viewer of [leader, admin] as const) {
        const service = createFindByIdService('public', rosterWithAnswers);
        const result = await service.findById('team-1', viewer);
        expect(result.members).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ id: 'member-3', formAnswers: [answer] }),
          ]),
        );
      }
    });
  });

  it('join throws 404 for a missing team', async () => {
    const db = createDbStub();
    db.select.mockReturnValue(selectChain([]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.join('team-x', { role: '개발' }, applicant.id)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('join blocks the leader and duplicate applicants with 400', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([{ id: 'member-1' }]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.join('team-1', {}, leader.id)).rejects.toThrow(BadRequestException);
    await expect(service.join('team-1', { role: '개발' }, applicant.id)).rejects.toThrow(
      BadRequestException,
    );
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('join inserts a pending member and notifies the leader', async () => {
    const memberRow = {
      id: 'member-2',
      teamId: 'team-1',
      userId: applicant.id,
      role: '개발',
      status: 'pending',
      formAnswers: [],
    };
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([{ applicationForm: null }]));
    const values = vi.fn().mockReturnValue({ returning: vi.fn().mockResolvedValue([memberRow]) });
    db.insert = vi.fn().mockReturnValue({ values });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);

    const result = await service.join('team-1', { role: '개발' }, applicant.id);

    expect(values).toHaveBeenCalledWith({
      teamId: 'team-1',
      userId: applicant.id,
      role: '개발',
      status: 'pending',
      formAnswers: [],
    });
    expect(notifications.create).toHaveBeenNthCalledWith(
      1,
      leader.id,
      'team_matching',
      { teamId: 'team-1', applicantUserId: applicant.id, role: '개발' },
      db,
    );
    expect(notifications.create).toHaveBeenNthCalledWith(
      2,
      applicant.id,
      'team.application.submitted',
      { teamId: 'team-1' },
      db,
    );
    expect(result).toEqual(memberRow);
  });

  it('join validates answers against the challenge application form and stores the snapshot', async () => {
    const applicationForm = [
      {
        id: 'q1',
        title: '포트폴리오 링크',
        type: 'short',
        options: [],
        required: true,
      },
    ];
    const db = createDbStub();
    // join당 select 3회(팀 → 중복 신청 → 챌린지 신청서) × 3번의 호출.
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([{ applicationForm }]))
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([{ applicationForm }]))
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([{ applicationForm }]));
    const values = vi.fn().mockReturnValue({ returning: vi.fn().mockResolvedValue([{}]) });
    db.insert = vi.fn().mockReturnValue({ values });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);

    // 존재하지 않는 질문 답변은 400 — 저장까지 가지 않는다.
    await expect(
      service.join('team-1', { formAnswers: [{ questionId: 'q-x', value: 'x' }] }, applicant.id),
    ).rejects.toThrow(BadRequestException);
    // 필수 질문 누락도 400.
    await expect(service.join('team-1', {}, applicant.id)).rejects.toThrow(BadRequestException);

    await service.join(
      'team-1',
      { role: '개발', formAnswers: [{ questionId: 'q1', value: 'https://a.dev' }] },
      applicant.id,
    );
    expect(values).toHaveBeenCalledWith({
      teamId: 'team-1',
      userId: applicant.id,
      role: '개발',
      status: 'pending',
      formAnswers: [
        {
          questionId: 'q1',
          title: '포트폴리오 링크',
          type: 'short',
          value: 'https://a.dev',
        },
      ],
    });
  });

  it('updateMember throws 403 for non-leaders but allows admins', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([{ id: 'member-1', userId: applicant.id }]))
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id, openRoles: [] }]))
      .mockReturnValueOnce(selectChain([{ id: 'member-1', userId: applicant.id }]))
      .mockReturnValueOnce(selectChain([{ total: 0 }]));
    const returning = vi.fn().mockResolvedValue([{ id: 'member-1', status: 'accepted' }]);
    db.update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockReturnValue({ returning }) }),
    });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);

    await expect(
      service.updateMember('team-1', 'member-1', { status: 'accepted' }, applicant),
    ).rejects.toThrow(ForbiddenException);

    const admin: AuthenticatedUser = { ...applicant, role: 'admin' };
    await service.updateMember('team-1', 'member-1', { status: 'accepted' }, admin);
    expect(returning).toHaveBeenCalled();
  });

  it('updateMember notifies the applicant with the decision', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([{ id: 'member-1', userId: applicant.id }]));
    const updated = { id: 'member-1', status: 'rejected' };
    const returning = vi.fn().mockResolvedValue([updated]);
    db.update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockReturnValue({ returning }) }),
    });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);

    const result = await service.updateMember('team-1', 'member-1', { status: 'rejected' }, leader);

    expect(result).toEqual(updated);
    expect(notifications.create).toHaveBeenCalledWith(applicant.id, 'team_matching', {
      teamId: 'team-1',
      status: 'rejected',
    });
  });

  it('updateMember throws 404 when the member row is missing', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(
      service.updateMember('team-1', 'member-x', { status: 'accepted' }, leader),
    ).rejects.toThrow(NotFoundException);
  });

  it('updateMember throws 400 when the leader decides their own membership', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(
        selectChain([{ id: 'member-1', userId: leader.id, status: 'accepted' }]),
      );
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(
      service.updateMember('team-1', 'member-1', { status: 'rejected' }, leader),
    ).rejects.toThrow(BadRequestException);
    expect(db.update).not.toHaveBeenCalled();
  });

  it('updateMember stores the chat link for accepted members and includes it in the notification', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id, openRoles: [] }]))
      .mockReturnValueOnce(
        selectChain([{ id: 'member-1', userId: applicant.id, status: 'pending', chatLink: null }]),
      )
      .mockReturnValueOnce(selectChain([{ total: 0 }]));
    const set = vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: 'member-1', status: 'accepted' }]),
      }),
    });
    db.update = vi.fn().mockReturnValue({ set });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);

    await service.updateMember(
      'team-1',
      'member-1',
      { status: 'accepted', chatLink: 'https://open.kakao.com/o/abc' },
      leader,
    );

    expect(set).toHaveBeenCalledWith({
      status: 'accepted',
      chatLink: 'https://open.kakao.com/o/abc',
    });
    // 수락 시 팀 행을 잠가 동시 수락이 정원을 넘지 않게 직렬화한다.
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(db.execute).toHaveBeenCalledTimes(1);
    expect(notifications.create).toHaveBeenCalledWith(applicant.id, 'team_matching', {
      teamId: 'team-1',
      status: 'accepted',
      chatLink: 'https://open.kakao.com/o/abc',
    });
  });

  it('updateMember rejects accepting a member once confirmed members fill the team capacity', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(
        selectChain([
          { id: 'team-1', leaderUserId: leader.id, openRoles: [{ role: '개발', count: 1 }] },
        ]),
      )
      .mockReturnValueOnce(
        selectChain([{ id: 'member-3', userId: applicant.id, status: 'pending', chatLink: null }]),
      )
      .mockReturnValueOnce(selectChain([{ total: 2 }]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(
      service.updateMember('team-1', 'member-3', { status: 'accepted' }, leader),
    ).rejects.toThrow(BadRequestException);
    expect(db.execute).toHaveBeenCalledTimes(1);
    expect(db.update).not.toHaveBeenCalled();
  });

  it('updateMember clears the chat link when a member is rejected', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(
        selectChain([
          {
            id: 'member-1',
            userId: applicant.id,
            status: 'accepted',
            chatLink: 'https://open.kakao.com/o/abc',
          },
        ]),
      );
    const set = vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: 'member-1', status: 'rejected' }]),
      }),
    });
    db.update = vi.fn().mockReturnValue({ set });
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await service.updateMember('team-1', 'member-1', { status: 'rejected' }, leader);

    expect(set).toHaveBeenCalledWith({ status: 'rejected', chatLink: null });
  });

  it('listMyApplications returns applied and leader teams with titles', async () => {
    const rows = [
      {
        member: { id: 'member-1', teamId: 'team-1', userId: applicant.id, status: 'pending' },
        teamTitle: 'AI 해커톤 팀',
        challengeTitle: '2026 AI 챌린지',
      },
      {
        member: { id: 'member-2', teamId: 'team-2', userId: applicant.id, status: 'accepted' },
        teamTitle: '내가 만든 팀',
        challengeTitle: '공공데이터 챌린지',
      },
    ];
    const db = createDbStub();
    db.select.mockReturnValueOnce(selectChain(rows));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    const result = await service.listMyApplications(applicant.id);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      id: 'member-1',
      status: 'pending',
      teamTitle: 'AI 해커톤 팀',
      challengeTitle: '2026 AI 챌린지',
    });
    expect(result[1]).toMatchObject({
      id: 'member-2',
      status: 'accepted',
      teamTitle: '내가 만든 팀',
      challengeTitle: '공공데이터 챌린지',
    });
  });

  it('listManaged returns my teams with applicants, excluding my own member row', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(
        selectChain([
          {
            team: { id: 'team-1', title: 'AI 해커톤 팀', leaderUserId: leader.id },
            challengeTitle: '2026 AI 챌린지',
            challengePosterFileId: 'file-poster-1',
            challengeThumbnailFileId: 'file-thumb-1',
            businessName: '한국데이터산업진흥원',
          },
        ]),
      )
      .mockReturnValueOnce(
        // SQL(ne) already drops the leader's own row before rows reach the service.
        selectChain([
          {
            id: 'member-1',
            teamId: 'team-1',
            userId: applicant.id,
            name: 'Applicant',
            role: '개발',
            status: 'pending',
            chatLink: null,
            createdAt: '2026-09-01T00:00:00.000Z',
          },
        ]),
      );
    const files = createFilesStub({
      'file-poster-1': 'https://cdn.example.com/uploads/poster.webp',
      'file-thumb-1': 'https://cdn.example.com/uploads/thumb.webp',
    });
    const service = new TeamsService(db, createNotificationsStub() as any, files as any);

    const result = await service.listManaged(leader.id);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: 'team-1',
      challengeTitle: '2026 AI 챌린지',
      challengePosterUrl: 'https://cdn.example.com/uploads/poster.webp',
      challengeThumbnailUrl: 'https://cdn.example.com/uploads/thumb.webp',
      businessName: '한국데이터산업진흥원',
    });
    expect(files.resolvePublicUrls).toHaveBeenCalledWith(['file-poster-1']);
    expect(files.resolveThumbnailUrls).toHaveBeenCalledWith([
      { posterFileId: 'file-poster-1', thumbnailFileId: 'file-thumb-1' },
    ]);
    expect(result[0]?.members).toHaveLength(1);
    expect(result[0]?.members[0]).toMatchObject({ id: 'member-1', name: 'Applicant' });
  });

  it('listManaged skips the member query when I lead no teams', async () => {
    const db = createDbStub();
    db.select.mockReturnValueOnce(selectChain([]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.listManaged(leader.id)).resolves.toEqual([]);
    expect(db.select).toHaveBeenCalledTimes(1);
  });

  it('listManaged batches poster and thumbnail resolution and keeps null for missing or unavailable files', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(
        selectChain([
          {
            team: { id: 'team-1' },
            challengePosterFileId: 'ready',
            challengeThumbnailFileId: 'thumb-ready',
            challengeTitle: '첫 공고',
          },
          {
            team: { id: 'team-2' },
            challengePosterFileId: 'unavailable',
            challengeThumbnailFileId: 'thumb-missing',
            challengeTitle: '둘째 공고',
          },
          {
            team: { id: 'team-3' },
            challengePosterFileId: null,
            challengeThumbnailFileId: null,
            challengeTitle: '셋째 공고',
          },
          {
            team: { id: 'team-4' },
            challengePosterFileId: 'ready',
            challengeThumbnailFileId: 'thumb-ready',
            challengeTitle: '첫 공고',
          },
        ]),
      )
      .mockReturnValueOnce(selectChain([]));
    const files = createFilesStub({
      ready: 'https://cdn.example.com/poster.webp',
      'thumb-ready': 'https://cdn.example.com/thumb.webp',
    });
    const service = new TeamsService(db, createNotificationsStub() as any, files as any);

    const result = await service.listManaged(leader.id);

    expect(files.resolvePublicUrls).toHaveBeenCalledTimes(1);
    expect(files.resolveThumbnailUrls).toHaveBeenCalledTimes(1);
    expect(files.resolvePublicUrls).toHaveBeenCalledWith(['ready', 'unavailable', null, 'ready']);
    expect(result.map((team) => team.challengePosterUrl)).toEqual([
      'https://cdn.example.com/poster.webp',
      null,
      null,
      'https://cdn.example.com/poster.webp',
    ]);
    expect(result.map((team) => team.challengeThumbnailUrl)).toEqual([
      'https://cdn.example.com/thumb.webp',
      null,
      null,
      'https://cdn.example.com/thumb.webp',
    ]);
  });

  it('invite throws 403 for non-leaders', async () => {
    const db = createDbStub();
    db.select.mockReturnValue(selectChain([{ id: 'team-1', leaderUserId: leader.id }]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.invite('team-1', { userId: 'user-x' }, applicant)).rejects.toThrow(
      ForbiddenException,
    );
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('invite throws 400 for the leader themselves and 404 for a missing user or team', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.invite('team-1', { userId: leader.id }, leader)).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.invite('team-1', { userId: 'user-x' }, leader)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.invite('team-x', { userId: applicant.id }, leader)).rejects.toThrow(
      NotFoundException,
    );
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('invite throws 409 when the user already applied or was invited', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([{ id: applicant.id }]))
      .mockReturnValueOnce(selectChain([{ id: 'member-1' }]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.invite('team-1', { userId: applicant.id }, leader)).rejects.toThrow(
      ConflictException,
    );
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('invite inserts an invited member and notifies the invitee', async () => {
    const memberRow = {
      id: 'member-9',
      teamId: 'team-1',
      userId: applicant.id,
      role: '백엔드',
      status: 'invited',
    };
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([{ id: applicant.id }]))
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([{ used: 2 }]));
    const values = vi.fn().mockReturnValue({ returning: vi.fn().mockResolvedValue([memberRow]) });
    db.insert = vi.fn().mockReturnValue({ values });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);

    const result = await service.invite(
      'team-1',
      { userId: applicant.id, role: '백엔드', message: ' 함께해요 ' },
      leader,
    );

    expect(values).toHaveBeenCalledWith({
      teamId: 'team-1',
      userId: applicant.id,
      role: '백엔드',
      status: 'invited',
      scoutedAt: expect.any(Date),
      scoutMessage: '함께해요',
    });
    expect(notifications.create).toHaveBeenCalledWith(applicant.id, 'team_matching', {
      teamId: 'team-1',
      invitedUserId: applicant.id,
      memberId: 'member-9',
      role: '백엔드',
    });
    expect(result).toEqual(memberRow);
  });

  it('invite throws 409 once the team used all 3 scouts', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([{ id: applicant.id }]))
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([{ used: 3 }]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.invite('team-1', { userId: applicant.id }, leader)).rejects.toThrow(
      ConflictException,
    );
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('getScoutQuota reports remaining scouts to the leader only', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(selectChain([{ used: 1 }]))
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(service.getScoutQuota('team-1', leader)).resolves.toEqual({
      limit: 3,
      used: 1,
      remaining: 2,
    });
    await expect(service.getScoutQuota('team-1', applicant)).rejects.toThrow(ForbiddenException);
  });

  describe('getOffer', () => {
    const offerRow = {
      member: {
        id: 'member-9',
        userId: applicant.id,
        status: 'invited',
        role: '기획',
        scoutMessage: '안녕하세요',
        scoutedAt: new Date('2026-07-01T00:00:00Z'),
      },
      team: {
        id: 'team-1',
        leaderUserId: leader.id,
        title: '세모 세미나 기획팀',
        introduction: null,
        status: 'recruiting',
        openRoles: [{ role: '기획', count: 2 }],
      },
      challengeTitle: '신산업 기획 아이디어 공모전',
    };
    const arrangeReads = (row: unknown[]) => {
      const db = createDbStub();
      db.select
        .mockReturnValueOnce(selectChain(row))
        .mockReturnValueOnce(selectChain([{ id: leader.id, name: '팀장', badges: ['a', 'b'] }]))
        .mockReturnValueOnce(selectChain([{ total: 12 }]))
        .mockReturnValueOnce(selectChain([{ accepted: 2 }]));
      return new TeamsService(db, createNotificationsStub() as any, createFilesStub() as any);
    };

    it('returns the offer to the recipient with team and sender summary', async () => {
      const result = await arrangeReads([offerRow]).getOffer('member-9', applicant);

      expect(result).toMatchObject({
        id: 'member-9',
        status: 'invited',
        message: '안녕하세요',
        team: { title: '세모 세미나 기획팀', memberCount: 2, capacity: 3 },
        sender: { name: '팀장', challengeCount: 12, badgeCount: 2 },
      });
    });

    it('hides the offer from unrelated users and from plain applications', async () => {
      const stranger = { ...applicant, id: 'user-stranger' };
      await expect(arrangeReads([offerRow]).getOffer('member-9', stranger)).rejects.toThrow(
        NotFoundException,
      );
      const application = { ...offerRow, member: { ...offerRow.member, scoutedAt: null } };
      await expect(arrangeReads([application]).getOffer('member-9', applicant)).rejects.toThrow(
        NotFoundException,
      );
      await expect(arrangeReads([]).getOffer('member-x', applicant)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  it('updateMember lets the invitee accept their own invite and notifies the leader', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id, openRoles: [] }]))
      .mockReturnValueOnce(
        selectChain([{ id: 'member-9', userId: applicant.id, status: 'invited', chatLink: null }]),
      )
      .mockReturnValueOnce(selectChain([{ total: 0 }]));
    const set = vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: 'member-9', status: 'accepted' }]),
      }),
    });
    db.update = vi.fn().mockReturnValue({ set });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);

    await service.updateMember('team-1', 'member-9', { status: 'accepted' }, applicant);

    expect(set).toHaveBeenCalledWith({ status: 'accepted', chatLink: null });
    expect(notifications.create).toHaveBeenCalledWith(leader.id, 'team_matching', {
      teamId: 'team-1',
      applicantUserId: applicant.id,
      inviteAccepted: true,
    });
  });

  it('updateMember forbids the leader from accepting an invite on the invitee behalf', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(
        selectChain([{ id: 'member-9', userId: applicant.id, status: 'invited', chatLink: null }]),
      );
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(
      service.updateMember('team-1', 'member-9', { status: 'accepted' }, leader),
    ).rejects.toThrow(ForbiddenException);
  });

  it('updateMember invite rejection stores the decision without notifying the leader', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(
        selectChain([{ id: 'member-9', userId: applicant.id, status: 'invited', chatLink: null }]),
      );
    const set = vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: 'member-9', status: 'rejected' }]),
      }),
    });
    db.update = vi.fn().mockReturnValue({ set });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);

    await service.updateMember('team-1', 'member-9', { status: 'rejected' }, applicant);

    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('updateMember still forbids a non-leader deciding an application that is not their invite', async () => {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([{ id: 'team-1', leaderUserId: leader.id }]))
      .mockReturnValueOnce(
        selectChain([{ id: 'member-1', userId: applicant.id, status: 'pending' }]),
      );
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );

    await expect(
      service.updateMember('team-1', 'member-1', { status: 'accepted' }, applicant),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('TeamsService.decideMembers', () => {
  const team = { id: 'team-1', leaderUserId: leader.id, openRoles: [{ role: '개발', count: 2 }] };

  function setup(members: unknown[], confirmedTotal = 1) {
    const db = createDbStub();
    db.select
      .mockReturnValueOnce(selectChain([team]))
      .mockReturnValueOnce(selectChain(members))
      .mockReturnValueOnce(selectChain([{ total: confirmedTotal }]));
    const set = vi.fn((values: { status: string }) => ({
      where: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: 'row', status: values.status }]),
      }),
    }));
    db.update = vi.fn().mockReturnValue({ set });
    const notifications = createNotificationsStub();
    const service = new TeamsService(db, notifications as any, createFilesStub() as any);
    return { db, set, notifications, service };
  }

  const pending = (id: string, userId: string) => ({
    id,
    userId,
    status: 'pending',
    chatLink: null,
  });

  it('saves every decision and notification in one transaction', async () => {
    const { db, set, notifications, service } = setup([pending('m1', 'u1'), pending('m2', 'u2')]);

    const result = await service.decideMembers(
      'team-1',
      {
        decisions: [
          { memberId: 'm1', status: 'accepted' },
          { memberId: 'm2', status: 'rejected' },
        ],
        chatLink: 'https://open.kakao.com/o/abc',
      },
      leader,
    );

    expect(result).toHaveLength(2);
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(db.execute).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenNthCalledWith(1, {
      status: 'accepted',
      chatLink: 'https://open.kakao.com/o/abc',
    });
    expect(set).toHaveBeenNthCalledWith(2, { status: 'rejected', chatLink: null });
    // 알림도 같은 트랜잭션(tx)으로 남겨 결정과 함께 커밋·롤백된다.
    expect(notifications.create).toHaveBeenCalledWith(
      'u1',
      'team_matching',
      { teamId: 'team-1', status: 'accepted', chatLink: 'https://open.kakao.com/o/abc' },
      db,
    );
    expect(notifications.create).toHaveBeenCalledWith(
      'u2',
      'team_matching',
      { teamId: 'team-1', status: 'rejected' },
      db,
    );
  });

  it('rejects the whole batch before writing when acceptances exceed capacity', async () => {
    const { db, service } = setup(
      [pending('m1', 'u1'), pending('m2', 'u2'), pending('m3', 'u3')],
      1,
    );

    await expect(
      service.decideMembers(
        'team-1',
        {
          decisions: [
            { memberId: 'm1', status: 'accepted' },
            { memberId: 'm2', status: 'accepted' },
            { memberId: 'm3', status: 'accepted' },
          ],
        },
        leader,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(db.update).not.toHaveBeenCalled();
  });

  it('rejects unknown members, the leader row and leader-accepted invites without writing', async () => {
    for (const [members, error] of [
      [[], NotFoundException],
      [[pending('m1', leader.id)], BadRequestException],
      [[{ id: 'm1', userId: 'u1', status: 'invited', chatLink: null }], ForbiddenException],
    ] as const) {
      const { db, service } = setup([...members]);
      await expect(
        service.decideMembers(
          'team-1',
          { decisions: [{ memberId: 'm1', status: 'accepted' }] },
          leader,
        ),
      ).rejects.toThrow(error);
      expect(db.update).not.toHaveBeenCalled();
    }
  });

  it('only lets the leader or an admin decide, and refuses duplicate member ids', async () => {
    const { service } = setup([pending('m1', 'u1')]);
    await expect(
      service.decideMembers(
        'team-1',
        { decisions: [{ memberId: 'm1', status: 'accepted' }] },
        applicant,
      ),
    ).rejects.toThrow(ForbiddenException);

    const second = setup([pending('m1', 'u1')]);
    await expect(
      second.service.decideMembers(
        'team-1',
        {
          decisions: [
            { memberId: 'm1', status: 'accepted' },
            { memberId: 'm1', status: 'rejected' },
          ],
        },
        leader,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(second.db.transaction).not.toHaveBeenCalled();
  });
});

describe('TeamsService.remove', () => {
  function setup(rows: unknown[]) {
    const db = createDbStub();
    const lock = vi.fn().mockResolvedValue(rows);
    db.select.mockReturnValue({
      from: () => ({ where: () => ({ limit: () => ({ for: lock }) }) }),
    });
    db.delete = vi.fn(() => ({ where: vi.fn().mockResolvedValue(undefined) }));
    const service = new TeamsService(
      db,
      createNotificationsStub() as any,
      createFilesStub() as any,
    );
    return { db, lock, service };
  }

  it('lets the leader or an admin delete members first, then the team', async () => {
    for (const user of [leader, { ...applicant, role: 'admin' } as AuthenticatedUser]) {
      const { db, lock, service } = setup([{ leaderUserId: leader.id }]);
      await service.remove('team-1', user);
      expect(lock).toHaveBeenCalledWith('update');
      expect(db.transaction).toHaveBeenCalledTimes(1);
      expect(db.delete.mock.calls).toEqual([[teamMembers], [teams]]);
    }
  });

  it('refuses non-leaders and unknown teams without deleting', async () => {
    const other = setup([{ leaderUserId: leader.id }]);
    await expect(other.service.remove('team-1', applicant)).rejects.toThrow(ForbiddenException);
    expect(other.db.delete).not.toHaveBeenCalled();

    const missing = setup([]);
    await expect(missing.service.remove('team-1', leader)).rejects.toThrow(NotFoundException);
    expect(missing.db.delete).not.toHaveBeenCalled();
  });
});
