import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import type { AuthenticatedUser } from '../auth/jwt-auth.guard.js';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import {
  applications,
  businesses,
  challenges,
  teamMembers,
  teams,
  users,
} from '../../db/schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { FilesService } from '../files/files.service.js';
import { validateFormAnswers } from '../applications/form-answers.js';
import type { CreateTeamDto } from './dto/create-team.dto.js';
import type { InviteTeamDto } from './dto/invite-team.dto.js';
import type { JoinTeamDto } from './dto/join-team.dto.js';
import type { DecideTeamMembersDto } from './dto/decide-team-members.dto.js';
import type { UpdateTeamMemberDto } from './dto/update-team-member.dto.js';

export interface TeamListFilters {
  challengeId?: string;
  /** 콤마 구분 필요 역할 목록 — 하나라도 모집 중인 팀을 반환(OR). */
  role?: string;
  /** 콤마 구분 지역 목록 — 하나라도 일치하는 팀을 반환(OR, 정확 일치). */
  region?: string;
  q?: string;
}

/** 사람찾기 스카우트 제안은 팀당 이 횟수까지 보낼 수 있다(거절/취소돼도 차감). */
export const SCOUT_LIMIT_PER_TEAM = 3;

const splitList = (value?: string) =>
  (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

@Injectable()
export class TeamsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly notificationsService: NotificationsService,
    private readonly filesService: FilesService,
  ) {}

  // openRoles is jsonb, so the role filter scans slots in JS after one cheap
  // query; the table is small enough that this stays fast. Accepted members are
  // loaded in one extra query so list cards can show filled roles and headcount.
  async list(filters: TeamListFilters) {
    const rows = await this.db
      .select({
        team: teams,
        challengeTitle: challenges.title,
        challengePosterFileId: challenges.posterFileId,
        challengeThumbnailFileId: challenges.thumbnailFileId,
        leaderName: users.name,
      })
      .from(teams)
      .innerJoin(challenges, eq(teams.challengeId, challenges.id))
      .innerJoin(users, eq(teams.leaderUserId, users.id))
      .where(and(eq(challenges.visibility, 'public'), ne(teams.status, 'rejected')))
      .orderBy(desc(teams.createdAt));
    const q = filters.q?.toLowerCase();
    const regionList = splitList(filters.region);
    const roleList = splitList(filters.role);
    const matched = rows.filter(({ team }) => {
      if (filters.challengeId && team.challengeId !== filters.challengeId) return false;
      if (regionList.length && !regionList.includes(team.region ?? '')) return false;
      if (
        q &&
        !team.title.toLowerCase().includes(q) &&
        !(team.introduction ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (
        roleList.length &&
        !(team.openRoles ?? []).some((slot) => roleList.includes(slot.role ?? ''))
      ) {
        return false;
      }
      return true;
    });
    if (matched.length === 0) return [];

    const accepted = await this.db
      .select({ teamId: teamMembers.teamId, role: teamMembers.role })
      .from(teamMembers)
      .where(
        and(
          inArray(
            teamMembers.teamId,
            matched.map(({ team }) => team.id),
          ),
          eq(teamMembers.status, 'accepted'),
        ),
      );
    // 포스터 URL은 서버가 함께 내린다 — 클라이언트가 파일 API를 직접 호출하면 업로더 소유권 검사에 막힌다.
    const posterUrls = await this.filesService.resolvePublicUrls(
      matched.map(({ challengePosterFileId }) => challengePosterFileId),
    );
    const thumbnailUrls = await this.filesService.resolveThumbnailUrls(
      matched.map(({ challengePosterFileId, challengeThumbnailFileId }) => ({
        posterFileId: challengePosterFileId,
        thumbnailFileId: challengeThumbnailFileId,
      })),
    );
    return matched.map(
      (
        { team, challengeTitle, challengePosterFileId, challengeThumbnailFileId, leaderName },
        index,
      ) => ({
        ...team,
        challengeTitle,
        challengePosterFileId,
        challengeThumbnailFileId,
        challengePosterUrl: challengePosterFileId
          ? (posterUrls.get(challengePosterFileId) ?? null)
          : null,
        challengeThumbnailUrl: thumbnailUrls[index] ?? null,
        leaderName,
        filledRoles: accepted
          .filter((member) => member.teamId === team.id)
          .map((member) => member.role)
          .filter((role): role is string => !!role),
      }),
    );
  }

  /**
   * 팀 추천: 모집 중이고 내가 속하지 않은 팀을 내 포지션(모집 역할 일치)·지역·최신순으로 정렬한다.
   * list()의 응답 형태를 그대로 쓰므로 프론트가 팀 카드를 재사용한다.
   */
  async listRecommended(userId: string, requestedLimit?: number) {
    const limit = Math.max(1, Math.min(20, Number.isFinite(requestedLimit) ? requestedLimit! : 4));
    const [viewer] = await this.db
      .select({ position: users.position, region: users.region })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const mine = await this.db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .where(
        and(
          eq(teamMembers.userId, userId),
          inArray(teamMembers.status, ['accepted', 'pending', 'invited']),
        ),
      );
    const excluded = new Set(mine.map((row) => row.teamId));

    const all = await this.list({});
    const ranked = all
      .filter((team) => team.status === 'recruiting' && team.leaderUserId !== userId)
      .filter((team) => !excluded.has(team.id))
      .map((team) => ({
        team,
        score:
          (viewer?.position && (team.openRoles ?? []).some((slot) => slot.role === viewer.position)
            ? 10
            : 0) + (viewer?.region && team.region === viewer.region ? 5 : 0),
      }))
      // list()가 최신순이라 stable sort로 동점은 최신 모집글이 먼저 온다.
      .sort((left, right) => right.score - left.score)
      .slice(0, limit)
      .map(({ team }) => team);
    return ranked;
  }

  async create(dto: CreateTeamDto, user: AuthenticatedUser) {
    const [challenge] = await this.db
      .select({ id: challenges.id })
      .from(challenges)
      .where(and(eq(challenges.id, dto.challengeId), eq(challenges.visibility, 'public')))
      .limit(1);
    if (!challenge) throw new NotFoundException('챌린지를 찾을 수 없습니다.');

    return this.db.transaction(async (tx) => {
      const [team] = await tx
        .insert(teams)
        .values({
          challengeId: dto.challengeId,
          leaderUserId: user.id,
          title: dto.title?.trim() || `${user.name}의 팀`,
          leaderRole: dto.myRole,
          introduction: dto.introduction,
          preferred: dto.preferred,
          etc: dto.etc,
          region: dto.region,
          openRoles: dto.openRoles ?? [],
          status: 'recruiting',
        })
        .returning();
      if (!team) throw new Error('Failed to create team');

      // The creator joins their own team immediately as an accepted member.
      await tx.insert(teamMembers).values({
        teamId: team.id,
        userId: user.id,
        role: dto.myRole,
        status: 'accepted',
      });
      await this.notificationsService.create(
        user.id,
        'team.created',
        { teamId: team.id, challengeId: team.challengeId, title: team.title },
        tx,
      );
      return team;
    });
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const [row] = await this.db
      .select({
        team: teams,
        challengeTitle: challenges.title,
        challengePosterFileId: challenges.posterFileId,
        challengeThumbnailFileId: challenges.thumbnailFileId,
        challengeVisibility: challenges.visibility,
        leaderName: users.name,
      })
      .from(teams)
      .innerJoin(challenges, eq(teams.challengeId, challenges.id))
      .innerJoin(users, eq(teams.leaderUserId, users.id))
      .where(eq(teams.id, id))
      .limit(1);
    if (!row) throw new NotFoundException('팀을 찾을 수 없습니다.');

    const members = await this.db
      .select({
        id: teamMembers.id,
        userId: teamMembers.userId,
        name: users.name,
        role: teamMembers.role,
        status: teamMembers.status,
        formAnswers: teamMembers.formAnswers,
        profileImageFileId: users.profileImageFileId,
      })
      .from(teamMembers)
      .innerJoin(users, eq(teamMembers.userId, users.id))
      .where(eq(teamMembers.teamId, id));
    const profileImageUrls = await this.filesService.resolvePublicUrls(
      members.map((member) => member.profileImageFileId),
    );

    // list()는 비공개 챌린지를 아예 목록에서 제외하지만, 상세는 팀 관계자의 접근을 허용한다:
    // 비공개 챌린지의 팀은 리더·팀원(지원 포함)·관리자만 볼 수 있다.
    const isLeader = user?.id === row.team.leaderUserId;
    const isMember = user ? members.some((member) => member.userId === user.id) : false;
    if (row.challengeVisibility !== 'public' && !isLeader && !isMember && user?.role !== 'admin') {
      throw new NotFoundException('팀을 찾을 수 없습니다.');
    }
    // 지원 대기(pending)·초대 대기(invited) 명단은 리더와 팀원에게만 보인다 — 익명·일반
    // 방문자 응답에는 수락된 멤버만 담는다(팀원 본인 행은 팀원이니 그대로 노출된다).
    const canReview = isLeader || user?.role === 'admin';
    const visibleMembers = (
      isLeader || isMember || user?.role === 'admin'
        ? members
        : members.filter((member) => member.status === 'accepted')
    ).map(({ profileImageFileId, formAnswers, ...member }) => ({
      ...member,
      // 지원서 답변은 검토 권한(리더·관리자)이 있는 경우에만 남긴다 — 일반 열람은 프사와 기본 정보만 본다.
      ...(canReview ? { formAnswers } : {}),
      profileImageUrl: (profileImageFileId && profileImageUrls.get(profileImageFileId)) || null,
    }));

    return {
      ...row.team,
      challengeTitle: row.challengeTitle,
      challengePosterFileId: row.challengePosterFileId,
      challengeThumbnailFileId: row.challengeThumbnailFileId,
      challengePosterUrl: await this.filesService.resolvePublicUrl(row.challengePosterFileId),
      challengeThumbnailUrl: await this.filesService.resolveThumbnailUrl({
        posterFileId: row.challengePosterFileId,
        thumbnailFileId: row.challengeThumbnailFileId,
      }),
      leaderName: row.leaderName,
      members: visibleMembers,
    };
  }

  /** 모집글 삭제. 팀장(또는 관리자)만 할 수 있고, 팀원·지원·초대 행도 함께 지워 되돌릴 수 없다. */
  async remove(id: string, user: AuthenticatedUser) {
    await this.db.transaction(async (tx) => {
      // 팀 행을 잠가 삭제 도중 새 지원·초대 행이 끼어들지 못하게 한다.
      const [team] = await tx
        .select({ leaderUserId: teams.leaderUserId })
        .from(teams)
        .where(eq(teams.id, id))
        .limit(1)
        .for('update');
      if (!team) throw new NotFoundException('팀을 찾을 수 없습니다.');
      if (team.leaderUserId !== user.id && user.role !== 'admin') {
        throw new ForbiddenException('팀 리더만 모집글을 삭제할 수 있습니다.');
      }
      await tx.delete(teamMembers).where(eq(teamMembers.teamId, id));
      await tx.delete(teams).where(eq(teams.id, id));
    });
  }

  // 마이페이지 지원현황의 "팀 지원현황" — 내가 지원하거나 생성해 참여한 팀과 그 결과.
  async listMyApplications(userId: string) {
    const rows = await this.db
      .select({ member: teamMembers, teamTitle: teams.title, challengeTitle: challenges.title })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .innerJoin(challenges, eq(teams.challengeId, challenges.id))
      .where(eq(teamMembers.userId, userId))
      .orderBy(desc(teamMembers.createdAt));
    return rows.map(({ member, teamTitle, challengeTitle }) => ({
      ...member,
      teamTitle,
      challengeTitle,
    }));
  }

  // 팀 지원현황 관리 화면 — 내가 리더인 팀과 그 지원자 목록(팀장 본인 행 제외).
  async listManaged(userId: string) {
    const myTeams = await this.db
      .select({
        team: teams,
        challengeTitle: challenges.title,
        challengePosterFileId: challenges.posterFileId,
        challengeThumbnailFileId: challenges.thumbnailFileId,
        businessName: businesses.name,
      })
      .from(teams)
      .innerJoin(challenges, eq(teams.challengeId, challenges.id))
      .innerJoin(businesses, eq(challenges.businessId, businesses.id))
      .where(eq(teams.leaderUserId, userId))
      .orderBy(desc(teams.createdAt));
    if (myTeams.length === 0) return [];

    const members = await this.db
      .select({
        id: teamMembers.id,
        teamId: teamMembers.teamId,
        userId: teamMembers.userId,
        name: users.name,
        role: teamMembers.role,
        status: teamMembers.status,
        chatLink: teamMembers.chatLink,
        createdAt: teamMembers.createdAt,
      })
      .from(teamMembers)
      .innerJoin(users, eq(teamMembers.userId, users.id))
      .where(
        and(
          inArray(
            teamMembers.teamId,
            myTeams.map(({ team }) => team.id),
          ),
          ne(teamMembers.userId, userId),
        ),
      )
      .orderBy(desc(teamMembers.createdAt));
    const posterUrls = await this.filesService.resolvePublicUrls(
      myTeams.map(({ challengePosterFileId }) => challengePosterFileId),
    );
    const thumbnailUrls = await this.filesService.resolveThumbnailUrls(
      myTeams.map(({ challengePosterFileId, challengeThumbnailFileId }) => ({
        posterFileId: challengePosterFileId,
        thumbnailFileId: challengeThumbnailFileId,
      })),
    );
    return myTeams.map(
      (
        { team, challengeTitle, challengePosterFileId, challengeThumbnailFileId, businessName },
        index,
      ) => ({
        ...team,
        challengeTitle,
        challengePosterFileId,
        challengeThumbnailFileId,
        challengePosterUrl: challengePosterFileId
          ? (posterUrls.get(challengePosterFileId) ?? null)
          : null,
        challengeThumbnailUrl: thumbnailUrls[index] ?? null,
        businessName,
        members: members.filter((member) => member.teamId === team.id),
      }),
    );
  }

  async join(id: string, dto: JoinTeamDto, userId: string) {
    const [team] = await this.db.select().from(teams).where(eq(teams.id, id)).limit(1);
    if (!team) throw new NotFoundException('팀을 찾을 수 없습니다.');
    if (team.leaderUserId === userId) {
      throw new BadRequestException('이미 이 팀의 리더입니다.');
    }

    const [existing] = await this.db
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(and(eq(teamMembers.teamId, id), eq(teamMembers.userId, userId)))
      .limit(1);
    if (existing) throw new BadRequestException('이미 이 팀에 신청하셨습니다.');

    // 팀이 속한 챌린지의 신청서가 있으면 지원 답변을 검증·스냅샷해 함께 저장한다.
    // 신청서가 없는 챌린지는 답변을 받지 않는다(빈 배열 저장).
    const [challenge] = await this.db
      .select({ applicationForm: challenges.applicationForm })
      .from(challenges)
      .where(eq(challenges.id, team.challengeId))
      .limit(1);
    const formAnswers = validateFormAnswers(challenge?.applicationForm, dto.formAnswers);

    return this.db.transaction(async (tx) => {
      const [member] = await tx
        .insert(teamMembers)
        .values({ teamId: id, userId, role: dto.role, status: 'pending', formAnswers })
        .returning();
      if (!member) throw new Error('Failed to create team application');

      await this.notificationsService.create(
        team.leaderUserId,
        'team_matching',
        {
          teamId: id,
          applicantUserId: userId,
          ...(dto.role ? { role: dto.role } : {}),
        },
        tx,
      );
      await this.notificationsService.create(
        userId,
        'team.application.submitted',
        { teamId: id },
        tx,
      );
      return member;
    });
  }

  // 프로필의 '팀에 초대' — 팀장이 특정 사용자를 팀에 초대한다. 지원과 달리 방향이
  // 리더→사용자이므로 member 행을 invited 상태로 만들고, 초대받는 사람이 수락/거절한다.
  async invite(id: string, dto: InviteTeamDto, user: AuthenticatedUser) {
    const [team] = await this.db.select().from(teams).where(eq(teams.id, id)).limit(1);
    if (!team) throw new NotFoundException('팀을 찾을 수 없습니다.');
    if (team.leaderUserId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException('팀 리더만 팀원을 초대할 수 있습니다.');
    }
    if (dto.userId === team.leaderUserId) {
      throw new BadRequestException('리더는 이미 이 팀의 팀원입니다.');
    }

    const [target] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, dto.userId))
      .limit(1);
    if (!target) throw new NotFoundException('사용자를 찾을 수 없습니다.');

    const [existing] = await this.db
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(and(eq(teamMembers.teamId, id), eq(teamMembers.userId, dto.userId)))
      .limit(1);
    if (existing) throw new ConflictException('이미 지원하거나 초대된 멤버예요');

    // 팀 행을 잠가 동시 스카우트 요청이 한도(SCOUT_LIMIT_PER_TEAM)를 넘지 않게 직렬화한다.
    const member = await this.db.transaction(async (tx) => {
      await tx.execute(sql`select 1 from ${teams} where ${teams.id} = ${id} for update`);
      const { used } = await this.countScouts(id, tx);
      if (used >= SCOUT_LIMIT_PER_TEAM) {
        throw new ConflictException('이 팀의 스카우트 횟수를 모두 사용했어요');
      }

      const [created] = await tx
        .insert(teamMembers)
        .values({
          teamId: id,
          userId: dto.userId,
          role: dto.role,
          status: 'invited',
          scoutedAt: new Date(),
          scoutMessage: dto.message?.trim() || null,
        })
        .returning();
      return created!;
    });

    await this.notificationsService.create(dto.userId, 'team_matching', {
      teamId: id,
      invitedUserId: dto.userId,
      memberId: member.id,
      ...(dto.role ? { role: dto.role } : {}),
    });
    return member;
  }

  private async countScouts(teamId: string, executor: Pick<Database, 'select'> = this.db) {
    const [row] = await executor
      .select({ used: count() })
      .from(teamMembers)
      .where(and(eq(teamMembers.teamId, teamId), isNotNull(teamMembers.scoutedAt)));
    return { used: row?.used ?? 0 };
  }

  // 스카우트 제안 모달의 "남은 스카우트 n / 3". 팀장(또는 관리자)만 조회한다.
  async getScoutQuota(teamId: string, user: AuthenticatedUser) {
    const [team] = await this.db
      .select({ id: teams.id, leaderUserId: teams.leaderUserId })
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    if (!team) throw new NotFoundException('팀을 찾을 수 없습니다.');
    if (team.leaderUserId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException('팀 리더만 스카우트 잔여 횟수를 조회할 수 있습니다.');
    }
    const { used } = await this.countScouts(teamId);
    return {
      limit: SCOUT_LIMIT_PER_TEAM,
      used,
      remaining: Math.max(0, SCOUT_LIMIT_PER_TEAM - used),
    };
  }

  // 제안 상세(`/offers/{memberId}`) — 받은 사람 본인, 보낸 팀장, 관리자만 볼 수 있다.
  async getOffer(memberId: string, user: AuthenticatedUser) {
    const [row] = await this.db
      .select({
        member: teamMembers,
        team: teams,
        challengeTitle: challenges.title,
      })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .innerJoin(challenges, eq(teams.challengeId, challenges.id))
      .where(eq(teamMembers.id, memberId))
      .limit(1);
    // 제안(초대)이 아닌 지원 행이거나 권한이 없으면 존재 여부를 숨기려 404로 통일한다.
    if (!row || row.member.scoutedAt === null)
      throw new NotFoundException('제안을 찾을 수 없습니다.');
    const { member, team, challengeTitle } = row;
    const isRecipient = member.userId === user.id;
    const isSender = team.leaderUserId === user.id;
    if (!isRecipient && !isSender && user.role !== 'admin') {
      throw new NotFoundException('제안을 찾을 수 없습니다.');
    }

    const [leader] = await this.db
      .select({ id: users.id, name: users.name, badges: users.badges })
      .from(users)
      .where(eq(users.id, team.leaderUserId))
      .limit(1);
    const [challengeRow] = await this.db
      .select({ total: count() })
      .from(applications)
      .where(eq(applications.userId, team.leaderUserId));
    const [memberRow] = await this.db
      .select({ accepted: count() })
      .from(teamMembers)
      .where(and(eq(teamMembers.teamId, team.id), eq(teamMembers.status, 'accepted')));

    const capacity = 1 + team.openRoles.reduce((sum, slot) => sum + slot.count, 0);
    return {
      id: member.id,
      teamId: team.id,
      status: member.status,
      role: member.role,
      message: member.scoutMessage,
      receivedAt: member.scoutedAt,
      team: {
        id: team.id,
        title: team.title,
        challengeTitle,
        introduction: team.introduction,
        status: team.status,
        // 팀장 포함 인원 / 정원(팀장 + 모집 슬롯 합계). 팀장은 create에서 accepted 멤버로
        // 이미 들어가므로 accepted 수에 +1을 하지 않는다.
        memberCount: memberRow?.accepted ?? 0,
        capacity,
      },
      sender: {
        id: leader?.id ?? team.leaderUserId,
        name: leader?.name ?? null,
        challengeCount: challengeRow?.total ?? 0,
        badgeCount: leader?.badges.length ?? 0,
      },
    };
  }

  async updateMember(
    teamId: string,
    memberId: string,
    dto: UpdateTeamMemberDto,
    user: AuthenticatedUser,
  ) {
    const [team] = await this.db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
    if (!team) throw new NotFoundException('팀을 찾을 수 없습니다.');
    const [member] = await this.db
      .select()
      .from(teamMembers)
      .where(and(eq(teamMembers.id, memberId), eq(teamMembers.teamId, teamId)))
      .limit(1);
    if (!member) throw new NotFoundException('팀원을 찾을 수 없습니다.');
    const isLeader = team.leaderUserId === user.id || user.role === 'admin';
    // 초대받은 사람은 본인의 초대(invited)에 한해 직접 수락/거절할 수 있다.
    const isInviteResponse = member.userId === user.id && member.status === 'invited';
    if (!isLeader && !isInviteResponse) {
      throw new ForbiddenException('팀 리더만 가입 신청을 처리할 수 있습니다.');
    }
    if (member.userId === team.leaderUserId) {
      throw new BadRequestException('리더는 자신의 멤버십을 변경할 수 없습니다.');
    }

    // 초대(invited)의 수락은 초대받은 본인만 할 수 있다 — 리더는 거절(취소)만 가능하다.
    if (member.status === 'invited' && member.userId !== user.id && dto.status === 'accepted') {
      throw new ForbiddenException('초대받은 본인만 초대를 수락할 수 있습니다.');
    }

    // 가입 신청(pending)은 정원을 넘어도 받지만, 확정(accepted) 인원은 정원(리더 + 모집 슬롯 합계)을 넘길 수 없다.
    // 팀 행을 잠가 동시 수락 요청이 같은 확정 인원을 읽고 함께 통과하지 못하게 직렬화한다.
    const updated = await this.db.transaction(async (tx) => {
      if (dto.status === 'accepted' && member.status !== 'accepted') {
        await tx.execute(sql`select 1 from ${teams} where ${teams.id} = ${teamId} for update`);
        const [confirmed] = await tx
          .select({ total: count() })
          .from(teamMembers)
          .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.status, 'accepted')));
        const capacity = 1 + team.openRoles.reduce((sum, slot) => sum + slot.count, 0);
        if (Number(confirmed?.total ?? 0) >= capacity) {
          throw new BadRequestException('팀 정원이 가득 차 더 이상 수락할 수 없습니다.');
        }
      }

      const [row] = await tx
        .update(teamMembers)
        .set({
          status: dto.status,
          // 불합격으로 바뀌면 이전에 저장된 링크를 지워 합격자 전용 정보가 남지 않게 한다.
          chatLink: dto.status === 'rejected' ? null : (dto.chatLink ?? member.chatLink),
        })
        .where(eq(teamMembers.id, memberId))
        .returning();
      return row;
    });

    if (isInviteResponse) {
      // 초대 수락 시에만 리더에게 알린다(거절은 지원자 관리 화면에서 확인).
      // inviteAccepted 마커로 '새 지원자' 알림과 설정 키를 분리한다.
      if (dto.status === 'accepted') {
        await this.notificationsService.create(team.leaderUserId, 'team_matching', {
          teamId,
          applicantUserId: member.userId,
          inviteAccepted: true,
        });
      }
    } else {
      await this.notificationsService.create(member.userId, 'team_matching', {
        teamId,
        status: dto.status,
        ...(dto.status === 'accepted' && dto.chatLink ? { chatLink: dto.chatLink } : {}),
      });
    }
    return updated;
  }

  /**
   * 팀 지원자 합격/불합격 일괄 결정. 팀장(또는 관리자)만 호출할 수 있고, 결정·정원 검사·알림을
   * 한 트랜잭션으로 처리해 일부만 반영되는 상태를 만들지 않는다. 하나라도 유효하지 않으면 전부 롤백된다.
   */
  async decideMembers(teamId: string, dto: DecideTeamMembersDto, user: AuthenticatedUser) {
    const [team] = await this.db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
    if (!team) throw new NotFoundException('팀을 찾을 수 없습니다.');
    if (team.leaderUserId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException('팀 리더만 가입 신청을 처리할 수 있습니다.');
    }
    const memberIds = dto.decisions.map((decision) => decision.memberId);
    if (new Set(memberIds).size !== memberIds.length) {
      throw new BadRequestException('같은 지원자를 한 번에 두 번 결정할 수 없습니다.');
    }

    return this.db.transaction(async (tx) => {
      // 단건 결정과 같은 잠금 — 동시 수락이 같은 확정 인원을 읽고 함께 통과하지 못하게 직렬화한다.
      await tx.execute(sql`select 1 from ${teams} where ${teams.id} = ${teamId} for update`);
      const members = await tx
        .select()
        .from(teamMembers)
        .where(and(eq(teamMembers.teamId, teamId), inArray(teamMembers.id, memberIds)));
      const byId = new Map(members.map((member) => [member.id, member]));
      for (const decision of dto.decisions) {
        const member = byId.get(decision.memberId);
        if (!member) throw new NotFoundException('팀원을 찾을 수 없습니다.');
        if (member.userId === team.leaderUserId) {
          throw new BadRequestException('리더는 자신의 멤버십을 변경할 수 없습니다.');
        }
        if (member.status === 'invited' && decision.status === 'accepted') {
          throw new ForbiddenException('초대받은 본인만 초대를 수락할 수 있습니다.');
        }
      }

      const newlyAccepted = dto.decisions.filter(
        (decision) =>
          decision.status === 'accepted' && byId.get(decision.memberId)?.status !== 'accepted',
      ).length;
      if (newlyAccepted > 0) {
        const [confirmed] = await tx
          .select({ total: count() })
          .from(teamMembers)
          .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.status, 'accepted')));
        const capacity = 1 + team.openRoles.reduce((sum, slot) => sum + slot.count, 0);
        if (Number(confirmed?.total ?? 0) + newlyAccepted > capacity) {
          throw new BadRequestException('팀 정원이 가득 차 더 이상 수락할 수 없습니다.');
        }
      }

      const updated: (typeof teamMembers.$inferSelect)[] = [];
      for (const decision of dto.decisions) {
        const member = byId.get(decision.memberId)!;
        const accepted = decision.status === 'accepted';
        const [row] = await tx
          .update(teamMembers)
          .set({
            status: decision.status,
            // 불합격으로 바뀌면 이전에 저장된 링크를 지워 합격자 전용 정보가 남지 않게 한다.
            chatLink: accepted ? (dto.chatLink ?? member.chatLink) : null,
          })
          .where(eq(teamMembers.id, member.id))
          .returning();
        if (row) updated.push(row);
        await this.notificationsService.create(
          member.userId,
          'team_matching',
          {
            teamId,
            status: decision.status,
            ...(accepted && dto.chatLink ? { chatLink: dto.chatLink } : {}),
          },
          tx,
        );
      }
      return updated;
    });
  }
}
