/** 대시보드 추이 기간 계산(KST 날짜 'YYYY-MM-DD', 양 끝 포함). 서버 `resolveTrendRange`와 같은 규칙. */
export type DashboardPreset = '7' | '30' | '90' | 'all' | 'custom';
export type DateRange = { from: string; to: string };

const DAY_MS = 86_400_000;
export const MAX_RANGE_DAYS = 366;

export const kstToday = (now = Date.now()) =>
  new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);

export const shiftDay = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export const rangeDays = ({ from, to }: DateRange) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;

/** 오늘까지 최근 N일. */
export const lastDays = (days: number, now = Date.now()): DateRange => {
  const to = kstToday(now);
  return { from: shiftDay(to, -(days - 1)), to };
};

/** 직접 고른 기간의 문제를 사용자 문구로 돌려준다. 문제가 없으면 null. */
export function rangeError(range: Partial<DateRange>): string | null {
  if (!range.from || !range.to) return '시작일과 종료일을 모두 선택해 주세요.';
  if (range.from > range.to) return '시작일이 종료일보다 늦어요.';
  if (rangeDays(range as DateRange) > MAX_RANGE_DAYS)
    return `기간은 최대 ${MAX_RANGE_DAYS}일까지 볼 수 있어요.`;
  return null;
}
