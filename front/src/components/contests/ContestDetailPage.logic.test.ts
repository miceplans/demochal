import { describe, expect, it } from 'vitest';
import { buildGoogleCalendarUrl } from './ContestDetailPage.logic';

describe('buildGoogleCalendarUrl', () => {
  const href = buildGoogleCalendarUrl({
    title: 'AI, 데이터 & 공모전',
    // 2026-12-14 23:59 KST = 14:59 UTC
    endDate: '2026-12-14T14:59:00.000Z',
    url: 'https://www.semochall.com/contests/c-1',
    period: '2026.12.01 ~ 2026.12.14',
  });
  const url = new URL(href);

  it('Google 캘린더 일정 만들기 링크를 만든다', () => {
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('ctz')).toBe('Asia/Seoul');
  });

  it('접수 마감일(KST)을 종일 일정으로 담는다', () => {
    expect(url.searchParams.get('dates')).toBe('20261214/20261215');
  });

  it('UTC로는 전날이어도 KST 날짜를 쓴다', () => {
    const early = new URL(
      buildGoogleCalendarUrl({
        title: 't',
        // 2026-12-15 00:30 KST = 12-14 15:30 UTC
        endDate: '2026-12-14T15:30:00.000Z',
        url: 'https://x',
        period: '',
      }),
    );
    expect(early.searchParams.get('dates')).toBe('20261215/20261216');
    expect(early.searchParams.get('details')).toBe('https://x');
  });

  it('제목·설명의 특수문자를 인코딩해 그대로 전달한다', () => {
    expect(url.searchParams.get('text')).toBe('[접수 마감] AI, 데이터 & 공모전');
    expect(url.searchParams.get('details')).toBe(
      '접수기간 2026.12.01 ~ 2026.12.14\nhttps://www.semochall.com/contests/c-1',
    );
  });
});
