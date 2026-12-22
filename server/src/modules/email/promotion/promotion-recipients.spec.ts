import { describe, expect, it } from 'vitest';
import { parseCsv, selectPromotionRecipients } from './promotion-recipients.js';

const HEADER = '행사명,문의 이메일,접수 마감,이메일 전송여부,적용된 탭';
const sheet = (...rows: string[]) => [',세모챌 | 연락처,,,', HEADER, ...rows].join('\r\n');

describe('parseCsv', () => {
  it('handles quoted commas, quotes and newlines', () => {
    expect(parseCsv('"a, ""b""\nc",d\r\ne,')).toEqual([
      ['a, "b"\nc', 'd'],
      ['e', ''],
    ]);
  });
});

describe('selectPromotionRecipients', () => {
  it('keeps open notices only, soonest deadline first, one row per address', () => {
    const csv = sheet(
      '늦은 공고,late@example.com,2027-03-01,FALSE,IT/과학',
      '"쉼표, 공고",soon@example.com,2026-12-22,FALSE,디자인/예술',
      '중복,LATE@example.com,2027-04-01,FALSE,대외활동',
      '마감,closed@example.com,2026-12-21,FALSE,IT/과학',
      '마감일 없음,blank@example.com,,FALSE,IT/과학',
      '분야 없음,theme@example.com,2027-03-01,FALSE,',
      '형식 오류,not-an-email,2027-03-01,FALSE,IT/과학',
    );
    expect(selectPromotionRecipients(csv, '2026-12-22')).toEqual([
      { email: 'soon@example.com', theme: 'design' },
      { email: 'late@example.com', theme: 'it' },
    ]);
  });

  it('uses the first of several addresses and skips any address marked as sent', () => {
    const csv = sheet(
      '여러 주소,a@example.com | b@example.com,2027-03-01,FALSE,IT/과학',
      '아직,done@example.com,2027-03-01,FALSE,IT/과학',
      '보냄,done@example.com,2027-03-02,TRUE,IT/과학',
    );
    expect(selectPromotionRecipients(csv, '2026-12-22')).toEqual([
      { email: 'a@example.com', theme: 'it' },
    ]);
  });

  it('stops when no deadline is in YYYY-MM-DD format', () => {
    const csv = sheet('서식 변경,a@example.com,2027. 1. 31.,FALSE,IT/과학');
    expect(() => selectPromotionRecipients(csv, '2026-12-22')).toThrow('deadline format');
  });

  it('returns nothing, without an error, when every notice is closed', () => {
    const csv = sheet('마감,a@example.com,2026-12-01,FALSE,IT/과학');
    expect(selectPromotionRecipients(csv, '2026-12-22')).toEqual([]);
  });

  it('stops when a required column is missing', () => {
    expect(() => selectPromotionRecipients('행사명,이메일\na,b@example.com', '2026-12-22')).toThrow(
      'header not found',
    );
  });
});
