import { describe, expect, it } from 'vitest';
import { kstToday, lastDays, rangeDays, rangeError } from './dashboardRange';

// 2026-12-18 00:30 KST (UTC로는 전날)
const NOW = Date.parse('2026-12-17T15:30:00.000Z');

describe('dashboardRange', () => {
  it('computes KST today and the last N days', () => {
    expect(kstToday(NOW)).toBe('2026-12-18');
    expect(lastDays(7, NOW)).toEqual({ from: '2026-12-12', to: '2026-12-18' });
    expect(rangeDays({ from: '2026-12-12', to: '2026-12-18' })).toBe(7);
  });

  it('explains invalid custom ranges', () => {
    expect(rangeError({ from: '2026-12-01' })).toContain('모두 선택');
    expect(rangeError({ from: '2026-12-10', to: '2026-12-01' })).toContain('늦어요');
    expect(rangeError({ from: '2025-01-01', to: '2026-01-02' })).toContain('366일');
    expect(rangeError({ from: '2025-01-01', to: '2026-01-01' })).toBeNull();
  });
});
