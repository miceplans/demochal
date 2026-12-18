import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { bookmarks, challenges, teams, users } from '../../db/schema.js';
import { FilesService } from '../files/files.service.js';

export type BookmarkSort = 'deadline' | 'latest' | 'popular';

export interface BookmarkStatEntry {
  label: string;
  count: number;
}

// 개별 사용자가 통계에서 식별되지 않도록 최소 이 인원 이상일 때만 분포를 공개한다.
export const BOOKMARK_STATS_MIN_SAMPLE = 5;
const BOOKMARK_STATS_TOP = 5;

type BookmarkStatRow = {
  position: string | null;
  region: string | null;
  interests: string[] | null;
  stacks: string[] | null;
};

function topEntries(values: (string | null | undefined)[]): BookmarkStatEntry[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    const label = value?.trim();
    if (!label) continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko'))
    .slice(0, BOOKMARK_STATS_TOP);
}

function buildBookmarkStats(rows: BookmarkStatRow[]) {
  return {
    interests: topEntries(rows.flatMap((row) => row.interests ?? [])),
    stacks: topEntries(rows.flatMap((row) => row.stacks ?? [])),
    positions: topEntries(rows.map((row) => row.position)),
    regions: topEntries(rows.map((row) => row.region)),
  };
}

@Injectable()
export class BookmarksService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly filesService: FilesService,
  ) {}

  async list(userId: string, sort: BookmarkSort = 'latest') {
    const orderBy =
      sort === 'deadline'
        ? asc(challenges.endDate)
        : sort === 'popular'
          ? desc(challenges.viewCount)
          : desc(bookmarks.createdAt);
    const rows = await this.db
      .select({ challenge: challenges })
      .from(bookmarks)
      .innerJoin(challenges, eq(bookmarks.challengeId, challenges.id))
      .where(eq(bookmarks.userId, userId))
      .orderBy(orderBy);
    const posterUrls = await this.filesService.resolvePublicUrls(
      rows.map((row) => row.challenge.posterFileId),
    );
    const thumbnailUrls = await this.filesService.resolveThumbnailUrls(
      rows.map((row) => row.challenge),
    );
    const { bookmarkCounts, teamCounts } = await this.cardCounts(
      rows.map((row) => row.challenge.id),
    );
    return rows.map(({ challenge }, index) => ({
      ...challenge,
      posterUrl: challenge.posterFileId ? (posterUrls.get(challenge.posterFileId) ?? null) : null,
      thumbnailUrl: thumbnailUrls[index] ?? null,
      bookmarkCount: bookmarkCounts.get(challenge.id) ?? 0,
      teamCount: teamCounts.get(challenge.id) ?? 0,
    }));
  }

  /** 공개 목록 카드와 같은 기준의 하트 수·모집 중 팀 수를 챌린지별로 집계한다. */
  private async cardCounts(challengeIds: string[]) {
    if (challengeIds.length === 0) {
      return { bookmarkCounts: new Map<string, number>(), teamCounts: new Map<string, number>() };
    }
    const [bookmarkRows, teamRows] = await Promise.all([
      this.db
        .select({ challengeId: bookmarks.challengeId, total: count() })
        .from(bookmarks)
        .where(inArray(bookmarks.challengeId, challengeIds))
        .groupBy(bookmarks.challengeId),
      this.db
        .select({ challengeId: teams.challengeId, total: count() })
        .from(teams)
        .where(and(inArray(teams.challengeId, challengeIds), eq(teams.status, 'recruiting')))
        .groupBy(teams.challengeId),
    ]);
    return {
      bookmarkCounts: new Map(bookmarkRows.map((row) => [row.challengeId, Number(row.total)])),
      teamCounts: new Map(teamRows.map((row) => [row.challengeId, Number(row.total)])),
    };
  }

  async toggle(userId: string, challengeId: string, bookmarked: boolean) {
    if (bookmarked) {
      // Unique (userId, challengeId) makes a re-toggle idempotent.
      await this.db
        .insert(bookmarks)
        .values({ userId, challengeId })
        .onConflictDoNothing({ target: [bookmarks.userId, bookmarks.challengeId] });
    } else {
      await this.db
        .delete(bookmarks)
        .where(and(eq(bookmarks.userId, userId), eq(bookmarks.challengeId, challengeId)));
    }
    return { bookmarked };
  }

  // 공고 상세 "실시간 관심 현황". 집계 대상은 people 모듈과 같은 기준(탈퇴·정지 제외, 일반 사용자)이다.
  async bookmarkStats(challengeId: string, viewerId: string) {
    const [challenge] = await this.db
      .select({ id: challenges.id })
      .from(challenges)
      .where(eq(challenges.id, challengeId));
    if (!challenge) throw new NotFoundException('챌린지를 찾을 수 없습니다.');

    const [viewer] = await this.db
      .select({ interests: users.interests })
      .from(users)
      .where(eq(users.id, viewerId));
    // "내 정보 입력" 게이트 — 관심분야를 1개 이상 설정해야 통계가 열린다.
    const unlocked = (viewer?.interests ?? []).length > 0;

    const rows: BookmarkStatRow[] = await this.db
      .select({
        position: users.position,
        region: users.region,
        interests: users.interests,
        stacks: users.stacks,
      })
      .from(bookmarks)
      .innerJoin(users, eq(bookmarks.userId, users.id))
      .where(
        and(
          eq(bookmarks.challengeId, challengeId),
          isNull(users.withdrawnAt),
          eq(users.suspended, false),
          eq(users.role, 'user'),
        ),
      );

    const total = rows.length;
    const stats = unlocked && total >= BOOKMARK_STATS_MIN_SAMPLE ? buildBookmarkStats(rows) : null;
    return { total, unlocked, stats };
  }
}
