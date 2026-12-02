import { formatDateDotKst } from '@/lib/date';
import { htmlToSingleLine } from '@/lib/plain-text';

// 검색 결과 스니펫은 한글 약 80~100자에서 잘리므로, 클릭 판단에 필요한 핵심 정보(마감·주최·상금)를 앞에 두고
// 남는 자리만 소개 문구로 채운다. 문장 중간에서 끊기지 않도록 공백 경계에서 자르고 말줄임을 붙인다.
export const META_DESCRIPTION_MAX = 100;

type ChallengeForDescription = {
  title: string;
  endDate?: string | null;
  host?: string | null;
  organizer?: string | null;
  prizeAmount?: number | null;
  summary?: string | null;
  description?: string | null;
};

function truncateAtWord(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  // 공백이 너무 앞에 있으면(긴 단어) 글자 단위로 자른다.
  const base = lastSpace >= max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s,.·|-]+$/, '')}…`;
}

/** 공모전 상세 meta description — "마감 YYYY.MM.DD · 주최 OO · 총상금 N만원. 소개…" (최대 100자). */
export function contestMetaDescription(challenge: ChallengeForDescription): string {
  const org = challenge.host || challenge.organizer;
  const facts = [
    challenge.endDate ? `마감 ${formatDateDotKst(challenge.endDate)}` : '',
    org ? `주최 ${org}` : '',
    challenge.prizeAmount ? `총상금 ${challenge.prizeAmount.toLocaleString('ko-KR')}만원` : '',
  ].filter(Boolean);
  const intro = htmlToSingleLine(challenge.summary || challenge.description || '');
  const head = facts.length
    ? `${facts.join(' · ')}.`
    : `${challenge.title} 공모전 일정·자격·시상 정보.`;
  return truncateAtWord(intro ? `${head} ${intro}` : head, META_DESCRIPTION_MAX);
}
