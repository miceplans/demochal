import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { files, teamMembers, teams, users } from '../../db/schema.js';
import { buildPublicFileUrl } from '../files/public-file-url.js';

export interface PeopleFilters {
  q?: string;
  /** recent(기본) | name */
  sort?: string;
  /** 콤마 구분 포지션 — 하나라도 일치하면 반환(OR, 정확 일치). */
  position?: string;
  /** 콤마 구분 지역 — 하나라도 일치하면 반환(OR, 정확 일치). */
  region?: string;
  /** 콤마 구분 기술스택 — 하나라도 보유하면 반환(OR). */
  stack?: string;
}

/** 추천 페이지 조건 — 각각 콤마 구분, 모두 선택. */
export interface RecommendCriteria {
  position?: string;
  region?: string;
  stack?: string;
  /** 콤마 구분 직업(현재 활동) — 일치하면 가산점. */
  occupation?: string;
  /** 콤마 구분 필수 조건(awards | github | portfolio) — 모두 갖춘 사람만 반환. */
  badge?: string;
}

const BADGE_FLAGS = {
  awards: 'hasAwards',
  github: 'hasGithub',
  portfolio: 'hasPortfolio',
} as const;

const splitList = (value?: string) =>
  (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (ch) => `\\${ch}`);

const CARD_COLUMNS = {
  id: users.id,
  name: users.name,
  position: users.position,
  region: users.region,
  occupation: users.occupation,
  stacks: users.stacks,
  badges: users.badges,
  externalLinks: users.externalLinks,
  awardHistory: users.awardHistory,
  profileImageFileId: users.profileImageFileId,
};
type CardRow = {
  id: string;
  name: string | null;
  position: string | null;
  region: string | null;
  occupation: string | null;
  stacks: string[] | null;
  badges: string[] | null;
  externalLinks: unknown;
  awardHistory: unknown;
  profileImageFileId: string | null;
};

// 보는 사람이 팀장인 팀에 지원(pending)·초대(invited)됐거나 이미 합류(accepted)한 상태.
// 카드에서 스카우트 버튼을 ghost로 낮추는 기준이다(거절된 행은 다시 스카우트할 수 있어 제외).
const CONNECTED_MEMBER_STATUSES = ['pending', 'invited', 'accepted'];

// 탈퇴·정지 계정과 본인은 목록·추천에서 제외한다.
const visibleUserConditions = (viewerId: string) => [
  isNull(users.withdrawnAt),
  eq(users.suspended, false),
  eq(users.role, 'user'),
  // 프로필 비공개 사용자는 팀원 찾기 목록·추천에서 뺀다(프로필 상세는 그대로 열린다).
  eq(users.profilePrivate, false),
  ne(users.id, viewerId),
];

@Injectable()
export class PeopleService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  // TODO: "최신 활동 순"은 활동 로그가 없어 가입일(createdAt) 기준으로 대신한다.
  async list(filters: PeopleFilters, viewerId: string) {
    const conditions = visibleUserConditions(viewerId);
    const q = filters.q?.trim();
    if (q) conditions.push(ilike(users.name, `%${escapeLike(q)}%`));
    const positions = splitList(filters.position);
    if (positions.length > 0) conditions.push(inArray(users.position, positions));
    const regions = splitList(filters.region);
    if (regions.length > 0) conditions.push(inArray(users.region, regions));
    const stacks = splitList(filters.stack);
    if (stacks.length > 0) {
      conditions.push(
        or(...stacks.map((stack) => sql`jsonb_exists(${users.stacks}, ${stack})`)) ?? sql`true`,
      );
    }

    const rows = await this.db
      .select(CARD_COLUMNS)
      .from(users)
      .where(and(...conditions))
      .orderBy(filters.sort === 'name' ? asc(users.name) : desc(users.createdAt))
      .limit(200);
    return this.toCards(rows, viewerId);
  }

  /**
   * 팀원 추천. 조건(`criteria`)이 없으면 "나와 맞는 사람 찾기": 본인 기술스택·지역과 겹치는 순.
   * 조건이 있으면(추천 페이지) 요청한 포지션·기술스택·지역·직업과 하나 이상 일치하는 사람만 일치도순으로 돌려준다.
   * `badge`(수상 실적·깃허브·포트폴리오 인증)는 점수가 아닌 필수 조건으로, 선택한 것을 모두 갖춘 사람만 남긴다.
   * 최신 가입 200명만 후보로 점수화한다(소규모 가정 — 사용자가 늘면 SQL 점수화 + 인덱스로 교체).
   */
  async recommended(viewerId: string, requestedLimit?: number, criteria: RecommendCriteria = {}) {
    const limit = Math.max(1, Math.min(20, Number.isFinite(requestedLimit) ? requestedLimit! : 3));
    const wantedPositions = new Set(splitList(criteria.position));
    const wantedRegions = new Set(splitList(criteria.region));
    const wantedStacks = splitList(criteria.stack);
    const wantedOccupations = new Set(splitList(criteria.occupation));
    const requiredFlags = splitList(criteria.badge).flatMap((badge) =>
      badge in BADGE_FLAGS ? [BADGE_FLAGS[badge as keyof typeof BADGE_FLAGS]] : [],
    );
    const hasCriteria =
      wantedPositions.size + wantedRegions.size + wantedStacks.length + wantedOccupations.size > 0;

    let targetStacks = wantedStacks;
    let viewerRegion: string | null = null;
    if (!hasCriteria) {
      const [viewer] = await this.db
        .select({ stacks: users.stacks, region: users.region })
        .from(users)
        .where(eq(users.id, viewerId))
        .limit(1);
      targetStacks = viewer?.stacks ?? [];
      viewerRegion = viewer?.region ?? null;
    }
    const stackSet = new Set(targetStacks.map((stack) => stack.toLowerCase()));

    const rows = await this.db
      .select(CARD_COLUMNS)
      .from(users)
      .where(and(...visibleUserConditions(viewerId)))
      .orderBy(desc(users.createdAt))
      .limit(200);

    const ranked = rows
      .map((row) => {
        const shared = (row.stacks ?? []).filter((stack) => stackSet.has(stack.toLowerCase()));
        const regionMatch = hasCriteria
          ? row.region !== null && wantedRegions.has(row.region)
          : viewerRegion !== null && row.region === viewerRegion;
        const positionMatch = row.position !== null && wantedPositions.has(row.position);
        const occupationMatch = row.occupation !== null && wantedOccupations.has(row.occupation);
        const match =
          shared.length * 10 +
          (positionMatch ? 20 : 0) +
          (occupationMatch ? 15 : 0) +
          (regionMatch ? 5 : 0);
        const card = this.cardFlags(row.externalLinks, row.awardHistory);
        const score =
          match + (card.hasGithub ? 2 : 0) + (card.hasPortfolio ? 2 : 0) + (card.hasAwards ? 1 : 0);
        const meetsRequired = requiredFlags.every((flag) => card[flag]);
        return { row, match, score, meetsRequired };
      })
      .filter(({ match, meetsRequired }) => meetsRequired && (!hasCriteria || match > 0))
      .sort(
        (left, right) =>
          right.score - left.score ||
          (left.row.id < right.row.id ? -1 : left.row.id > right.row.id ? 1 : 0),
      )
      .slice(0, limit)
      .map(({ row }) => row);
    return this.toCards(ranked, viewerId);
  }

  private cardFlags(externalLinks: unknown, awardHistory: unknown) {
    const links = (Array.isArray(externalLinks) ? externalLinks : []) as {
      url?: unknown;
      portfolioBadge?: unknown;
    }[];
    const isGithub = (link: { url?: unknown }) =>
      typeof link.url === 'string' && link.url.toLowerCase().includes('github.com');
    return {
      // 카드에는 인증 배지 여부만 내려 개인 링크 URL은 목록에 노출하지 않는다.
      hasGithub: links.some(isGithub),
      // 링크만 추가해서는 주지 않는다. 신청 중(pending)은 숨기고 관리자가 승인한 링크만 인정한다.
      hasPortfolio: links.some((link) => !isGithub(link) && link.portfolioBadge === 'approved'),
      hasAwards: Array.isArray(awardHistory) && awardHistory.length > 0,
    };
  }

  private async toCards(rows: CardRow[], viewerId: string) {
    // 프로필 사진은 files를 한 번에 조회해 붙인다(카드마다 조회하는 N+1 방지).
    const fileIds = rows.flatMap((row) => (row.profileImageFileId ? [row.profileImageFileId] : []));
    const userIds = rows.map((row) => row.id);
    const [imageFiles, connectedRows] = await Promise.all([
      fileIds.length > 0
        ? this.db.select().from(files).where(inArray(files.id, fileIds))
        : Promise.resolve([]),
      userIds.length > 0
        ? this.db
            .select({ userId: teamMembers.userId })
            .from(teamMembers)
            .where(
              and(
                inArray(teamMembers.userId, userIds),
                inArray(teamMembers.status, CONNECTED_MEMBER_STATUSES),
                sql`${teamMembers.teamId} in (select ${teams.id} from ${teams} where ${teams.leaderUserId} = ${viewerId})`,
              ),
            )
        : Promise.resolve([]),
    ]);
    const urlById = new Map(imageFiles.map((file) => [file.id, buildPublicFileUrl(file)]));
    const connected = new Set(connectedRows.map((row) => row.userId));

    return rows.map(({ externalLinks, awardHistory, profileImageFileId, ...person }) => ({
      ...person,
      badges: Array.isArray(person.badges) ? person.badges : [],
      profileImageUrl: (profileImageFileId && urlById.get(profileImageFileId)) || null,
      ...this.cardFlags(externalLinks, awardHistory),
      connectedToMyTeam: connected.has(person.id),
    }));
  }
}
