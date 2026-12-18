const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const DAY_MS = 86_400_000;

export type ReportDays = 7 | 30;

/** 'YYYY-MM-DD' 날짜의 한글 요일. 브라우저 시간대에 따라 하루 밀리지 않도록 UTC로 계산한다. */
export const weekdayLabel = (date: string) =>
  WEEKDAYS[new Date(`${date.slice(0, 10)}T00:00:00Z`).getUTCDay()] ?? date;

export const monthDayLabel = (date: string) => {
  const [, month, day] = date.slice(0, 10).split('-');
  return `${Number(month)}/${Number(day)}`;
};

/** 집계 기준(Asia/Seoul) 날짜 문자열. */
export const seoulDate = (date: Date) =>
  new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** 조회 기간. 이미 끝난 광고는 빈 그래프 대신 종료일까지의 성과를 보여준다. */
export function reportRange(days: ReportDays, adEndDate: string, now = new Date()) {
  const today = seoulDate(now);
  const adEnd = adEndDate.slice(0, 10);
  const to = adEnd < today ? adEnd : today;
  const from = new Date(new Date(`${to}T00:00:00Z`).getTime() - (days - 1) * DAY_MS)
    .toISOString()
    .slice(0, 10);
  return { from, to };
}

/** 최근 N개월 결제 금액. 환불된 결제는 제외하고, 결제가 없는 달도 0원으로 채운다. */
export function monthlySpend(
  items: { amount: number; paidAt: string | null; status: string }[],
  months = 6,
  now = new Date(),
) {
  const [year, month] = seoulDate(now).split('-').map(Number) as [number, number];
  const totals = new Map<string, number>();
  for (let i = months - 1; i >= 0; i -= 1) {
    totals.set(new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7), 0);
  }
  for (const item of items) {
    if (item.status !== 'paid' || !item.paidAt) continue;
    const key = seoulDate(new Date(item.paidAt)).slice(0, 7);
    const current = totals.get(key);
    if (current !== undefined) totals.set(key, current + Math.abs(item.amount));
  }
  return [...totals].map(([key, value]) => {
    const [y, m] = key.split('-').map(Number);
    return { label: `${m}월`, title: `${y}년 ${m}월`, value };
  });
}
