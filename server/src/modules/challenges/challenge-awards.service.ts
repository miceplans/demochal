import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { businesses, challengeAwards, challenges } from '../../db/schema.js';
import type { CreateChallengeAwardDto } from './dto/create-challenge-award.dto.js';

const PUBLIC_CHALLENGE_STATUSES = ['published', 'closed'];

/**
 * 챌린지 수상작(시상 결과). 공개 상세에 노출하고, 등록 시각(createdAt)을 워커의
 * '관심분야 새 수상작' 알림 스캔(ChallengeNotificationScanService)이 기준으로 쓴다.
 */
@Injectable()
export class ChallengeAwardsService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /** 공개(게시·마감, public) 챌린지의 수상작 목록. 비공개 챌린지는 존재를 드러내지 않게 404. */
  async listPublic(challengeId: string) {
    const [challenge] = await this.db
      .select({ id: challenges.id })
      .from(challenges)
      .where(
        and(
          eq(challenges.id, challengeId),
          inArray(challenges.status, PUBLIC_CHALLENGE_STATUSES),
          eq(challenges.visibility, 'public'),
        ),
      )
      .limit(1);
    if (!challenge) throw new NotFoundException('챌린지를 찾을 수 없습니다.');
    return this.list(challengeId);
  }

  /** 소유 기관(또는 관리자)의 수상작 목록 — 게시 전 공고도 관리 화면에서 볼 수 있다. */
  async listForOwner(challengeId: string, user: { id: string; role: string }) {
    await this.assertOwner(challengeId, user);
    return this.list(challengeId);
  }

  async create(
    challengeId: string,
    dto: CreateChallengeAwardDto,
    user: { id: string; role: string },
  ) {
    await this.assertOwner(challengeId, user);
    const [award] = await this.db
      .insert(challengeAwards)
      .values({
        challengeId,
        rank: dto.rank.trim(),
        winnerName: dto.winnerName.trim(),
        description: dto.description?.trim() || null,
      })
      .returning();
    return award;
  }

  async remove(challengeId: string, awardId: string, user: { id: string; role: string }) {
    await this.assertOwner(challengeId, user);
    const [deleted] = await this.db
      .delete(challengeAwards)
      .where(and(eq(challengeAwards.id, awardId), eq(challengeAwards.challengeId, challengeId)))
      .returning({ id: challengeAwards.id });
    if (!deleted) throw new NotFoundException('수상작을 찾을 수 없습니다.');
    return { deleted: true };
  }

  private list(challengeId: string) {
    return this.db
      .select()
      .from(challengeAwards)
      .where(eq(challengeAwards.challengeId, challengeId))
      .orderBy(asc(challengeAwards.createdAt), asc(challengeAwards.id));
  }

  // 권한이 없으면 존재 여부를 드러내지 않도록 404(ChallengesService.update와 동일 기준).
  private async assertOwner(challengeId: string, user: { id: string; role: string }) {
    const ownership =
      user.role === 'admin'
        ? eq(challenges.id, challengeId)
        : and(eq(challenges.id, challengeId), eq(businesses.ownerUserId, user.id));
    const [row] = await this.db
      .select({ id: challenges.id })
      .from(challenges)
      .innerJoin(businesses, eq(businesses.id, challenges.businessId))
      .where(ownership)
      .limit(1);
    if (!row) throw new NotFoundException('챌린지를 찾을 수 없습니다.');
  }
}
