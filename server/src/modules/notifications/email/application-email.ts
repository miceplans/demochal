import { renderEmailLayout, type RenderedEmail } from './email-layout.js';

// 주최자가 지원자에게 보내는 결과 메일의 outbox 이벤트. worker.ts가 이메일 큐로 중계한다.
export const APPLICATION_EMAIL_EVENT = 'application.email';

export type ApplicationEmailResult = 'pass' | 'fail' | 'undecided';

/** 행 ID만 큐로 보낸다 — 수신 주소·본문은 outbox/SQS에 남기지 않는다. */
export interface ApplicationEmailPayload {
  applicationEmailId: string;
}

export interface ApplicationEmailJobMessage {
  eventId: string;
  payload: ApplicationEmailPayload;
}

export function parseApplicationEmailJob(raw: unknown): ApplicationEmailJobMessage | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { eventId, payload } = raw as { eventId?: unknown; payload?: unknown };
  if (typeof eventId !== 'string' || typeof payload !== 'object' || payload === null) return null;
  const { applicationEmailId } = payload as { applicationEmailId?: unknown };
  return typeof applicationEmailId === 'string'
    ? { eventId, payload: { applicationEmailId } }
    : null;
}

const RESULT_LABEL: Record<ApplicationEmailResult, string> = {
  pass: '합격',
  fail: '불합격',
  undecided: '미정',
};

export const usesResultPlaceholder = (...templates: string[]) =>
  templates.some((template) => template.includes('{결과}'));

export interface ApplicationEmailInput {
  subject: string;
  body: string;
  result: ApplicationEmailResult;
  applicantName: string | null;
  challengeTitle: string;
  businessName: string;
  inquiryContact: string | null;
  frontendOrigin: string;
}

/** 주최자가 쓴 제목·본문의 자리표시자를 채워 공통 메일 디자인에 싣는다(HTML escape는 레이아웃이 한다). */
export function renderApplicationEmail(input: ApplicationEmailInput): RenderedEmail {
  const values: Record<string, string> = {
    이름: input.applicantName?.trim() || '지원자',
    행사명: input.challengeTitle,
    결과: RESULT_LABEL[input.result],
  };
  // 한 번에 치환해, 이름이나 행사명에 든 자리표시자가 다시 치환되지 않게 한다.
  const fill = (template: string) =>
    template.replace(/\{(이름|행사명|결과)\}/g, (match, key: string) => values[key] ?? match);
  const origin = input.frontendOrigin.replace(/\/+$/, '');
  const subject = fill(input.subject).replace(/[\r\n]+/g, ' ');
  const contact = input.inquiryContact?.trim();

  return renderEmailLayout({
    subject,
    title: subject,
    // 빈 줄도 한 줄 높이를 갖도록 nbsp로 채운다.
    lines: fill(input.body)
      .split(/\r?\n/)
      .map((line) => line || '\u00a0'),
    notice: contact ? `문의: ${contact}` : '문의 사항은 주최 기관에 연락해 주세요.',
    button: {
      label: '지원현황 확인하기',
      textLabel: '지원현황 확인하기',
      url: `${origin}/my/applications`,
    },
    footer: `본 메일은 ${input.businessName}의 요청으로 세모챌이 보내는 안내 메일이며 발신 전용입니다.`,
    origin,
    brand: 'semo',
  });
}
