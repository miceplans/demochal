import type { Application } from '@semochal/api-client';

export type ApplicationStat = {
  key: string;
  label: string;
  match: (row: Application) => boolean;
};

/** 신청자 응답 요약 카드 — key는 상태별 응답 목록 주소(`/applications/responses/:key`)로도 쓴다. */
export const APPLICATION_STATS: ApplicationStat[] = [
  { key: 'all', label: '전체 응답 수', match: () => true },
  { key: 'submitted', label: '제출 완료 수', match: (r) => r.status !== 'pending' },
  { key: 'reviewing', label: '검토 중', match: (r) => r.status === 'reviewing' },
  { key: 'accepted', label: '선정', match: (r) => r.status === 'accepted' },
  { key: 'rejected', label: '미선정', match: (r) => r.status === 'rejected' },
];

export const findApplicationStat = (key: string) =>
  APPLICATION_STATS.find((stat) => stat.key === key);

/** 목록 제목용 이름 — "전체 응답 수" → "전체 응답". */
export const applicationStatTitle = (stat: ApplicationStat) => stat.label.replace(/ 수$/, '');
