import { PROMOTION_EMAIL_HTML } from './promotion-email.html.js';

interface PromotionCopy {
  /** 메일을 받을 공고의 분야(challenge-themes.ts의 slug). */
  themes: string[];
  /** 제목과 인사말에서 공고를 부르는 이름. */
  notice: string;
  /** 소식을 전할 대상. */
  audience: string;
}

// 분야별 메일 문구(세모챌_분야별_메일문구.xlsx). 제목·인사말의 틀은 같고 공고 이름과 대상만 다르다.
export const PROMOTION_COPIES: PromotionCopy[] = [
  {
    themes: ['planning-idea', 'marketing', 'video-photo'],
    notice: '공모전 공고',
    audience: '참신한 아이디어와 콘텐츠로 도전하려는 참가자들',
  },
  {
    themes: ['design', 'literature'],
    notice: '공모 공고',
    audience: '자신만의 작품과 생각을 펼치고 싶은 창작자들',
  },
  { themes: ['sports'], notice: '대회 공고', audience: '승부와 열정에 관심 있는 도전자들' },
  {
    themes: ['it'],
    notice: '경진대회 공고',
    audience: '기술로 문제를 해결하고 싶은 개발자와 연구자들',
  },
  {
    themes: ['startup-career'],
    notice: '모집 공고',
    audience: '새로운 시작과 성장을 준비하는 예비 창업자·취업 준비생들',
  },
  {
    themes: ['lecture'],
    notice: '교육 프로그램 공고',
    audience: '배움과 성장에 관심 있는 참가자들',
  },
  {
    themes: ['lifestyle', 'global', 'extracurricular'],
    notice: '참가자 모집 공고',
    audience: '더 나은 사회와 새로운 경험에 관심 있는 참가자들',
  },
];

/** 공고 분야에 맞는 홍보 메일을 만든다. 이미지는 `origin`의 정적 파일을 쓴다. */
export function renderPromotionEmail(theme: string, origin: string) {
  const copy = PROMOTION_COPIES.find((item) => item.themes.includes(theme));
  if (!copy) throw new Error(`Unknown promotion email theme: ${theme}`);
  const greeting = [
    '안녕하세요. 세상의 모든 챌린지를 연결하는 ‘세모챌’ 운영팀입니다.',
    `현재 진행 중인 ${copy.notice}를 확인하고,`,
    `${copy.audience}에게 소식을 더 널리 알리실 수 있도록`,
    '세모챌을 소개해 드리고자 연락드립니다.',
  ];
  const [hello, checked, ...purpose] = greeting;
  return {
    subject: `(광고) [세모챌] 진행 중인 ${copy.notice}, 세모챌에서 한 번 더 알려 보세요`,
    html: PROMOTION_EMAIL_HTML.replaceAll('{{ASSETS}}', `${origin}/assets/email/promotion`).replace(
      '{{GREETING}}',
      `${hello}<br>${checked}<br><strong>${purpose.join('<br>')}</strong>`,
    ),
    text: [
      ...greeting,
      '',
      '1. 추가 홍보 채널로 활용해 보세요',
      '이미 참가자를 모집하고 계시더라도 세모챌에 공고를 함께 등록하여 행사 소식을 알리실 수 있습니다.',
      '세모챌 둘러보기: https://www.semochall.com',
      '',
      '2. 공모전·경진대회 기획 및 운영 대행도 가능',
      '필요한 업무를 전체 또는 일부만 협의하여 대행할 수 있습니다.',
      '운영 대행 문의하기: https://biz.semochall.com/#inquiry',
      '',
      '궁금하신 점은 이메일로 편하게 회신 주세요.',
      '세모챌 운영팀 드림',
      '',
      '운영사 ㈜마이스플랜즈 / T. 051-783-1170 / M. mice@miceplans.com',
      '본 메일은 공개된 모집 공고의 담당자 연락처로 1회 발송된 안내 메일입니다.',
      '더 이상 수신을 원하지 않으시면 mice@miceplans.com으로 “수신거부”라고 보내 주세요.',
    ].join('\n'),
  };
}
