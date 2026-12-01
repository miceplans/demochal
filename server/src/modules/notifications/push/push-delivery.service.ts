import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import webpush, { WebPushError } from 'web-push';
import { DRIZZLE, type Database } from '../../../db/drizzle.provider.js';
import { notifications, pushSubscriptions } from '../../../db/schema.js';
import { env } from '../../../config/env.js';
import { isAllowedPushEndpoint, type NotificationPushPayload } from './web-push-config.js';

// 푸시 서비스가 이 기간 안에 기기에 전달하지 못하면 버린다(오래된 알림 방지).
const PUSH_TTL_SECONDS = 24 * 60 * 60;

/**
 * 워커가 notification.push outbox 행마다 호출한다. 푸시 본문에는 알림 내용·개인정보를 싣지 않고
 * 일반 문구와 알림함 링크만 보낸다(잠금화면 노출 대비). 만료된 구독(404/410)은 지운다.
 * 일시 오류가 하나라도 있으면 예외로 outbox 재시도에 맡긴다 — 이미 받은 기기에 중복될 수 있다.
 */
@Injectable()
export class PushDeliveryService {
  private readonly logger = new Logger(PushDeliveryService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async deliver(payload: NotificationPushPayload): Promise<void> {
    const [notification] = await this.db
      .select({ userId: notifications.userId })
      .from(notifications)
      .where(eq(notifications.id, payload.notificationId))
      .limit(1);
    if (!notification) return;
    const subscriptions = await this.db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, notification.userId));
    if (subscriptions.length === 0) return;

    const body = JSON.stringify({
      title: '세모챌',
      body: '새 알림이 도착했어요. 눌러서 확인해 보세요.',
      url: '/notifications',
    });
    const expired: string[] = [];
    let transientFailure = false;
    for (const subscription of subscriptions) {
      // 저장 시 검증하지만, 허용 목록이 바뀐 뒤 남은 행도 외부 요청 전에 다시 막는다.
      if (!isAllowedPushEndpoint(subscription.endpoint)) {
        expired.push(subscription.id);
        continue;
      }
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          body,
          {
            TTL: PUSH_TTL_SECONDS,
            vapidDetails: {
              subject: env.vapidSubject,
              publicKey: env.vapidPublicKey,
              privateKey: env.vapidPrivateKey,
            },
          },
        );
      } catch (error) {
        if (
          error instanceof WebPushError &&
          (error.statusCode === 404 || error.statusCode === 410)
        ) {
          expired.push(subscription.id);
        } else {
          transientFailure = true;
          // 엔드포인트 URL은 기기 식별자라 로그에 남기지 않는다.
          this.logger.warn(
            `Web push send failed (${error instanceof WebPushError ? error.statusCode : 'error'})`,
          );
        }
      }
    }
    if (expired.length > 0) {
      await this.db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, expired));
    }
    if (transientFailure) throw new Error('Web push delivery failed for some subscriptions');
  }
}
