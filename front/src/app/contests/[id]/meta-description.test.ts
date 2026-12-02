import { describe, expect, it } from 'vitest';
import { META_DESCRIPTION_MAX, contestMetaDescription } from './meta-description';

describe('contestMetaDescription', () => {
  it('puts deadline, host and prize first', () => {
    expect(
      contestMetaDescription({
        title: '데이터 공모전',
        endDate: '2026-10-16T14:59:59.000Z',
        host: '세모재단',
        prizeAmount: 1500,
        summary: '<p>공공데이터 활용 아이디어</p>',
      }),
    ).toBe('마감 2026.10.16 · 주최 세모재단 · 총상금 1,500만원. 공공데이터 활용 아이디어');
  });

  it('truncates long intros at a word boundary with an ellipsis', () => {
    const result = contestMetaDescription({
      title: 't',
      endDate: '2026-10-16T14:59:59.000Z',
      host: '세모재단',
      summary: '청년 창업 아이디어를 모집합니다 '.repeat(10),
    });
    expect(result.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
    expect(result.endsWith('…')).toBe(true);
    expect(result).not.toMatch(/\s…$/);
  });

  it('falls back to a generic line without facts or intro', () => {
    expect(contestMetaDescription({ title: '해커톤' })).toBe('해커톤 공모전 일정·자격·시상 정보.');
  });
});
