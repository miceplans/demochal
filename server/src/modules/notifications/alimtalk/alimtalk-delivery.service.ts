import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../db/drizzle.provider.js';
import { notifications, teams, users } from '../../../db/schema.js';
import {
  alimtalkKindFor,
  alimtalkTemplateId,
  type NotificationAlimtalkPayload,
} from './alimtalk-config.js';
import { SolapiClient } from './solapi.client.js';

/**
 * 워커가 notification.alimtalk outbox 행마다 호출한다. 인증된 휴대폰 번호가 없거나 정지·탈퇴한
 * 회원은 조용히 건너뛰고, 발송 실패는 예외로 던져 outbox 재시도에 맡긴다(at-least-once).
 * 반려 사유·채팅방 링크는 싣지 않는다 — 수신자가 사이트에서 확인한다.
 */
@Injectable()
export class AlimtalkDeliveryService {
  private readonly logger = new Logger(AlimtalkDeliveryService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly solapi: SolapiClient,
  ) {}

  async deliver({ notificationId }: NotificationAlimtalkPayload): Promise<void> {
    const [row] = await this.db
      .select({
        type: notifications.type,
        payload: notifications.payload,
        name: users.name,
        phone: users.phone,
        phoneVerifiedAt: users.phoneVerifiedAt,
        suspended: users.suspended,
        withdrawnAt: users.withdrawnAt,
      })
      .from(notifications)
      .innerJoin(users, eq(notifications.userId, users.id))
      .where(eq(notifications.id, notificationId))
      .limit(1);
    if (!row?.phone || !row.phoneVerifiedAt || row.suspended || row.withdrawnAt) return;

    const payload = (row.payload ?? {}) as Record<string, unknown>;
    const kind = alimtalkKindFor(row.type, payload);
    const templateId = kind && alimtalkTemplateId(kind);
    if (!kind || !templateId) return;

    const variables: Record<string, string> = { 이름: row.name || '회원' };
    if (kind === 'content_rejected') {
      variables['제목'] =
        (typeof payload.title === 'string' && payload.title.trim()) || '등록한 글';
    } else if (kind.startsWith('team_')) {
      variables['팀명'] = await this.teamTitle(payload.teamId);
    }

    try {
      await this.solapi.sendAlimtalk({ to: row.phone, templateId, variables });
    } catch (error) {
      // 전화번호는 남기지 않는다. SolapiClient의 에러 메시지에는 상태 코드만 있다.
      this.logger.warn(
        `Alimtalk ${kind} failed: ${error instanceof Error ? error.message : 'error'}`,
      );
      throw error;
    }
  }

  private async teamTitle(teamId: unknown): Promise<string> {
    if (typeof teamId !== 'string') return '팀';
    const [team] = await this.db
      .select({ title: teams.title })
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    return team?.title || '팀';
  }
}
