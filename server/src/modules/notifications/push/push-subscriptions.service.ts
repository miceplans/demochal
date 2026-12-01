import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../db/drizzle.provider.js';
import { pushSubscriptions } from '../../../db/schema.js';
import { env } from '../../../config/env.js';
import { isAllowedPushEndpoint, isPushConfigured } from './web-push-config.js';
import type {
  DeletePushSubscriptionDto,
  SavePushSubscriptionDto,
} from './push-subscription.dto.js';

@Injectable()
export class PushSubscriptionsService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /** 프론트가 구독에 쓸 VAPID 공개키. 꺼져 있으면 enabled=false로 토글을 숨기게 한다. */
  getConfig() {
    return isPushConfigured()
      ? { enabled: true, publicKey: env.vapidPublicKey }
      : { enabled: false, publicKey: null };
  }

  /**
   * 같은 엔드포인트(기기·브라우저)는 하나만 둔다 — 다른 계정으로 로그인해 다시 구독하면
   * 소유자를 바꿔, 이전 계정의 알림이 이 기기로 가지 않게 한다.
   */
  async save(userId: string, dto: SavePushSubscriptionDto) {
    if (!isPushConfigured())
      throw new ServiceUnavailableException('푸시 알림을 지원하지 않습니다.');
    if (!isAllowedPushEndpoint(dto.endpoint)) {
      throw new BadRequestException('지원하지 않는 푸시 서비스입니다.');
    }
    await this.db
      .insert(pushSubscriptions)
      .values({ userId, endpoint: dto.endpoint, p256dh: dto.keys.p256dh, auth: dto.keys.auth })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId, p256dh: dto.keys.p256dh, auth: dto.keys.auth },
      });
    return { subscribed: true };
  }

  async remove(userId: string, dto: DeletePushSubscriptionDto) {
    await this.db
      .delete(pushSubscriptions)
      .where(
        and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, dto.endpoint)),
      );
    return { subscribed: false };
  }
}
