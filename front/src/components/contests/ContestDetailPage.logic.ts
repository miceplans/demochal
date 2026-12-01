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

// '캘린더에 추가'용 iCalendar(RFC 5545) — 접수 마감일(KST)을 종일 일정 하나로 만든다.
// https://datatracker.ietf.org/doc/html/rfc5545
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const icsDate = (time: number) =>
  new Date(time + KST_OFFSET_MS).toISOString().slice(0, 10).replace(/-/g, '');
const icsText = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/([;,])/g, '\\$1')
    .replace(/\r?\n/g, '\\n');
// 콘텐츠 줄은 75옥텟마다 CRLF + 공백으로 접는다(RFC 5545 3.1). UTF-8 문자 중간에서는 자르지 않는다.
const encoder = new TextEncoder();
const foldIcsLine = (line: string) => {
  const parts: string[] = [];
  let current = '';
  let octets = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    // 이어지는 줄은 앞의 공백 1옥텟을 포함해 75옥텟을 넘지 않게 한다.
    if (octets + size > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = '';
      octets = 0;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
};
function buildDeadlineIcs({
  id,
  title,
  endDate,
  url,
  period,
  now = Date.now(),
}: {
  id: string;
  title: string;
  endDate: string;
  url: string;
  period: string;
  now?: number;
}) {
  const end = new Date(endDate).getTime();
  const stamp = new Date(now)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SEMO//Challenge Deadline//KO',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:challenge-${id}-deadline@semo`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(end)}`,
    `DTEND;VALUE=DATE:${icsDate(end + 24 * 60 * 60 * 1000)}`,
    `SUMMARY:${icsText(`[접수 마감] ${title}`)}`,
    `DESCRIPTION:${icsText(`접수기간 ${period}\n${url}`)}`,
    `URL:${url}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(foldIcsLine)
    .join('\r\n');
}

export { buildDeadlineIcs, formatDate, formatDateTime, splitPlainItems };
