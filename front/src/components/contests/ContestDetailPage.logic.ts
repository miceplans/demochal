import { formatDateDotKst, formatDateTimeDotKst } from '@/lib/date';

// 상세는 서버에서도 렌더되므로(크롤러용) 실행 환경 시간대(Vercel=UTC)가 아닌 KST로 고정해 하이드레이션 결과를 맞춘다.
const formatDate = (value?: string) => (value ? formatDateDotKst(value) : '');
const formatDateTime = (value?: string) => (value ? formatDateTimeDotKst(value) : '');

// 줄바꿈 없이 이어 붙은 평문 공고는 항목 기호(○, " - ") 앞에서 줄을 나눠 보여준다.
const splitPlainItems = (text: string) =>
  text.includes('\n')
    ? text
    : text
        .replace(/\s*○\s*/g, '\n○ ')
        .replace(/ - (?=\S)/g, '\n- ')
        .trim();

// '캘린더에 추가' — 접수기간(KST)을 종일 일정으로 채운 Google 캘린더 일정 만들기 링크.
// dates는 종일 일정이면 YYYYMMDD/YYYYMMDD(종료일 미포함)로 넘긴다.
// TODO: 공식 문서화된 파라미터가 아니므로 동작이 바뀌면 확인 — https://github.com/InteractionDesignFoundation/add-event-to-calendar-docs/blob/main/services/google.md
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const kstDate = (time: number) =>
  new Date(time + KST_OFFSET_MS).toISOString().slice(0, 10).replace(/-/g, '');
function buildGoogleCalendarUrl({
  title,
  startDate,
  endDate,
  url,
  period,
}: {
  title: string;
  startDate?: string;
  endDate: string;
  url: string;
  period: string;
}) {
  const end = new Date(endDate).getTime();
  // 접수 시작일이 없거나 파싱 불가하면 마감일 하루 일정으로 폴드백한다.
  const parsedStart = startDate ? new Date(startDate).getTime() : NaN;
  const start = Number.isNaN(parsedStart) ? end : parsedStart;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `[접수기간] ${title}`,
    dates: `${kstDate(start)}/${kstDate(end + DAY_MS)}`,
    details: [period && `접수기간 ${period}`, url].filter(Boolean).join('\n'),
    ctz: 'Asia/Seoul',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

// 외부 링크는 http/https만 앵커로 연다(javascript:, data: 등 차단).
function toSafeHttpUrl(value?: string | null): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export { buildGoogleCalendarUrl, formatDate, formatDateTime, splitPlainItems, toSafeHttpUrl };
