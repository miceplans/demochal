import { env } from '../../../config/env.js';

// Outbox event type processed directly by the worker (no SQS queue): PushDeliveryService.
export const NOTIFICATION_PUSH_EVENT = 'notification.push';

/**
 * Outbox payload — only the notification id; the worker re-reads the row and subscriptions.
 * `subscriptionIds` is set by a partial-failure retry so only the devices that failed are resent.
 */
export interface NotificationPushPayload {
  notificationId: string;
  subscriptionIds?: string[];
}

/**
 * VAPID 키 셋이 모두 있어야 Web Push를 켠다. 없으면 구독 API는 비활성 응답을 내리고
 * 알림 생성 시 push outbox 행을 만들지 않아, 나중에 켜도 묵은 푸시가 몰려 나가지 않는다.
 */
export function isPushConfigured(): boolean {
  return Boolean(env.vapidPublicKey && env.vapidPrivateKey && env.vapidSubject);
}

export function parseNotificationPushPayload(raw: unknown): NotificationPushPayload | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { notificationId, subscriptionIds } = raw as {
    notificationId?: unknown;
    subscriptionIds?: unknown;
  };
  if (typeof notificationId !== 'string') return null;
  if (subscriptionIds === undefined) return { notificationId };
  if (!Array.isArray(subscriptionIds) || !subscriptionIds.every((id) => typeof id === 'string')) {
    return null;
  }
  return { notificationId, subscriptionIds };
}

// 구독 엔드포인트는 클라이언트가 보내는 URL이라, 워커가 임의 주소로 요청하지 않도록(SSRF)
// 주요 브라우저 푸시 서비스 호스트만 허용한다.
// Chrome·Edge(FCM), Firefox(Mozilla autopush), Edge 레거시(WNS), Safari(Apple Push).
const PUSH_SERVICE_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'notify.windows.com',
  'push.apple.com',
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port !== '') return false;
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}
