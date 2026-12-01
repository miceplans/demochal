import { describe, expect, it } from 'vitest';
import { buildDeadlineIcs } from './ContestDetailPage.logic';

describe('buildDeadlineIcs', () => {
  const ics = buildDeadlineIcs({
    id: 'c-1',
    title: 'AI, 데이터; 공모전',
    // 2026-12-14 23:59 KST = 14:59 UTC
    endDate: '2026-12-14T14:59:00.000Z',
    url: 'https://www.semochall.com/contests/c-1',
    period: '2026.12.01 ~ 2026.12.14',
    now: Date.UTC(2026, 11, 1, 0, 0, 0),
  });

  it('접수 마감일(KST)을 종일 일정으로 담는다', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20261214');
    expect(ics).toContain('DTEND;VALUE=DATE:20261215');
    expect(ics).toContain('DTSTAMP:20261201T000000Z');
  });

  it('제목의 쉼표·세미콜론을 RFC 5545 규칙대로 이스케이프한다', () => {
    expect(ics).toContain('SUMMARY:[접수 마감] AI\\, 데이터\\; 공모전');
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
  });
});
