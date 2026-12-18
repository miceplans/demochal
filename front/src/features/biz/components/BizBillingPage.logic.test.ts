import { describe, expect, it } from 'vitest';
import { monthlySpend, reportRange, weekdayLabel } from './BizBillingPage.logic';

describe('weekdayLabel', () => {
  it('월요일부터 일요일까지 한글 요일로 표시한다', () => {
    const week = Array.from({ length: 7 }, (_, i) => weekdayLabel(`2026-12-${14 + i}`));
    expect(week).toEqual(['월', '화', '수', '목', '금', '토', '일']);
  });
});

describe('reportRange', () => {
  // UTC로는 16일이지만 서울은 17일인 시각
  const now = new Date('2026-12-16T16:00:00Z');

  it('진행 중인 광고는 서울 기준 오늘까지 조회한다', () => {
    expect(reportRange(7, '2026-12-31', now)).toEqual({ from: '2026-12-11', to: '2026-12-17' });
    expect(reportRange(30, '2026-12-31', now)).toEqual({ from: '2026-11-18', to: '2026-12-17' });
  });

  it('끝난 광고는 종료일까지 조회한다', () => {
    expect(reportRange(7, '2026-10-10T00:00:00.000Z', now)).toEqual({
      from: '2026-10-04',
      to: '2026-10-10',
    });
  });
});

describe('monthlySpend', () => {
  const now = new Date('2026-01-15T00:00:00Z');

  it('연도를 넘어 빈 달을 0원으로 채우고 서울 기준 월로 합산한다', () => {
    const result = monthlySpend(
      [
        { amount: -50_000, paidAt: '2025-12-31T16:00:00Z', status: 'paid' },
        { amount: -30_000, paidAt: '2026-01-02T00:00:00Z', status: 'paid' },
        { amount: -10_000, paidAt: '2025-11-02T00:00:00Z', status: 'paid' },
      ],
      3,
      now,
    );
    expect(result).toEqual([
      { label: '11월', title: '2025년 11월', value: 10_000 },
      { label: '12월', title: '2025년 12월', value: 0 },
      { label: '1월', title: '2026년 1월', value: 80_000 },
    ]);
  });

  it('환불·결제일 없음·기간 밖 결제는 제외한다', () => {
    const result = monthlySpend(
      [
        { amount: 50_000, paidAt: '2026-01-02T00:00:00Z', status: 'refunded' },
        { amount: -50_000, paidAt: null, status: 'paid' },
        { amount: -50_000, paidAt: '2025-01-02T00:00:00Z', status: 'paid' },
      ],
      2,
      now,
    );
    expect(result.map((row) => row.value)).toEqual([0, 0]);
  });
});
