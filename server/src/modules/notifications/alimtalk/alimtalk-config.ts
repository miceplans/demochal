import { env } from '../../../config/env.js';

// Outbox event type processed directly by the worker (no SQS queue): AlimtalkDeliveryService.
export const NOTIFICATION_ALIMTALK_EVENT = 'notification.alimtalk';

/** 카카오 심사를 받은 템플릿 하나에 대응한다. 문안은 server/docs/alimtalk-templates.md. */
export const ALIMTALK_KINDS = [
  'team_applicant',
  'team_accepted',
  'team_rejected',
  'team_invited',
  'verification_approved',
  'verification_rejected',
  'content_rejected',
] as const;
export type AlimtalkKind = (typeof ALIMTALK_KINDS)[number];

/** Outbox payload — 전화번호를 복제하지 않도록 알림 id만 싣고, 워커가 다시 조회한다. */
export interface NotificationAlimtalkPayload {
  notificationId: string;
}

/**
 * 솔라피 키와 채널 ID가 모두 있어야 알림톡을 켠다. 없으면 outbox 행도, 휴대폰 번호 저장도 하지 않는다.
 */
export function isAlimtalkConfigured(): boolean {
  return Boolean(env.solapiApiKey && env.solapiApiSecret && env.kakaoChannelPfId);
}

/** 심사를 통과해 ALIMTALK_TEMPLATE_IDS에 등록된 템플릿만 발송한다. */
export function alimtalkTemplateId(kind: AlimtalkKind): string | undefined {
  return env.alimtalkTemplateIds[kind];
}

/** 알림톡으로 보내지 않는 알림이면 null. */
export function alimtalkKindFor(
  type: string,
  payload: Record<string, unknown>,
): AlimtalkKind | null {
  if (type === 'verification.result') {
    return payload.status === 'verified' || payload.status === 'approved'
      ? 'verification_approved'
      : 'verification_rejected';
  }
  if (type === 'content.rejected') return 'content_rejected';
  if (type === 'team_matching') {
    if (typeof payload.invitedUserId === 'string') return 'team_invited';
    if (typeof payload.applicantUserId === 'string') {
      // 초대 수락 알림은 '새 지원자' 템플릿과 내용이 달라 보내지 않는다.
      return payload.inviteAccepted === true ? null : 'team_applicant';
    }
    if (payload.status === 'accepted') return 'team_accepted';
    if (payload.status === 'rejected') return 'team_rejected';
  }
  return null;
}

export function parseNotificationAlimtalkPayload(raw: unknown): NotificationAlimtalkPayload | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { notificationId } = raw as { notificationId?: unknown };
  return typeof notificationId === 'string' ? { notificationId } : null;
}

/** 카카오 `+82 10-1234-5678` → `01012345678`. 국내 휴대폰 번호가 아니면 null. */
export function normalizeKoreanMobile(raw: string): string | null {
  const digits = raw
    .trim()
    .replace(/^\+82[\s-]*0?/, '0')
    .replace(/[\s-]/g, '');
  return /^01[016789]\d{7,8}$/.test(digits) ? digits : null;
}
