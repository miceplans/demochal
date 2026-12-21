import type { Application } from '@semochal/api-client';

export type ApplicationResult = Application['evaluation'];
export type RecipientGroup = ApplicationResult | 'all';

export const MAX_EMAIL_RECIPIENTS = 1000;

export const RESULT_LABEL: Record<ApplicationResult, string> = {
  pass: '합격',
  fail: '불합격',
  undecided: '미정',
};

/** 평가상태가 우선이고, 평가 없이 신청 상태만 합격·불합격이면 그 결과를 쓴다(서버 applicationResult와 같은 규칙). */
export function applicationResult(
  row: Pick<Application, 'evaluation' | 'status'>,
): ApplicationResult {
  if (row.evaluation !== 'undecided') return row.evaluation;
  if (row.status === 'accepted') return 'pass';
  if (row.status === 'rejected') return 'fail';
  return 'undecided';
}

export const inGroup = (row: Application, group: RecipientGroup) =>
  group === 'all' || applicationResult(row) === group;

/** 아직 결과 메일을 보내지 않았거나 발송에 실패한 지원자 — 대상 기본 선택값. */
export const needsEmail = (row: Application) => !row.lastEmail || row.lastEmail.status === 'failed';

export const EMAIL_TEMPLATES: Record<RecipientGroup, { subject: string; body: string }> = {
  pass: {
    subject: '[{행사명}] 합격을 축하드립니다',
    body: '{이름}님, 안녕하세요.\n\n{행사명}에 합격하셨습니다. 축하드립니다.\n이후 일정은 다시 안내드리겠습니다.',
  },
  fail: {
    subject: '[{행사명}] 지원 결과 안내',
    body: '{이름}님, 안녕하세요.\n\n{행사명}에 지원해 주셔서 감사합니다.\n아쉽게도 이번에는 함께하지 못하게 되었습니다.',
  },
  undecided: {
    subject: '[{행사명}] 안내드립니다',
    body: '{이름}님, 안녕하세요.\n\n',
  },
  all: {
    subject: '[{행사명}] 지원 결과 안내',
    body: '{이름}님, 안녕하세요.\n\n{행사명} 지원 결과는 {결과}입니다.\n지원해 주셔서 감사합니다.',
  },
};

/** 미리보기용 치환 — 실제 발송은 서버(renderApplicationEmail)가 같은 규칙으로 치환한다. */
export function fillTemplate(template: string, row: Application, challengeTitle: string) {
  const values: Record<string, string> = {
    이름: row.applicantName?.trim() || '지원자',
    행사명: challengeTitle,
    결과: RESULT_LABEL[applicationResult(row)],
  };
  return template.replace(/\{(이름|행사명|결과)\}/g, (match, key: string) => values[key] ?? match);
}
