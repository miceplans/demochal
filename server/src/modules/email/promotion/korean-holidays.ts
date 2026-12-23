// 구글 공개 "대한민국의 휴일" 캘린더. 대체공휴일을 포함하며 인증 키가 필요 없다.
const HOLIDAY_ICS_URL =
  'https://calendar.google.com/calendar/ical/ko.south_korea%23holiday%40group.v.calendar.google.com/public/basic.ics';
const TIMEOUT_MS = 30_000;

/** ICS에서 공휴일 날짜(YYYYMMDD)만 고른다. 설명이 "기념일"인 날(크리스마스 이브 등)은 뺀다. */
export function parseHolidays(ics: string): Set<string> {
  const dates = new Set<string>();
  for (const event of ics.split('BEGIN:VEVENT').slice(1)) {
    const date = /^DTSTART;VALUE=DATE:(\d{8})/m.exec(event)?.[1];
    if (date && /^DESCRIPTION:공휴일/m.test(event)) dates.add(date);
  }
  return dates;
}

/** 공휴일인지 확인한다(date: YYYY-MM-DD). 확인할 수 없으면 false 대신 오류를 던진다. */
export async function isKoreanHoliday(date: string): Promise<boolean> {
  const response = await fetch(HOLIDAY_ICS_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Holiday calendar is not readable (${response.status})`);
  const holidays = parseHolidays(await response.text());
  // 형식이 바뀌면 모든 날이 평일로 보이므로, 그해 공휴일이 하나도 없으면 오류로 본다.
  const year = date.slice(0, 4);
  if (![...holidays].some((holiday) => holiday.startsWith(year))) {
    throw new Error(`Holiday calendar has no holidays for ${year}`);
  }
  return holidays.has(date.replaceAll('-', ''));
}
