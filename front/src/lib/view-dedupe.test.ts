import { beforeEach, describe, expect, it } from 'vitest';
import { claimChallengeView, VIEW_DEDUPE_WINDOW_MS } from './view-dedupe';

describe('claimChallengeView', () => {
  beforeEach(() => window.localStorage.clear());

  it('처음 연 공고는 기록하고, 30분 안에 다시 열면 기록하지 않는다', () => {
    expect(claimChallengeView('a', 1_000)).toBe(true);
    expect(claimChallengeView('a', 1_000 + VIEW_DEDUPE_WINDOW_MS - 1)).toBe(false);
  });

  it('30분이 지나면 다시 조회로 기록한다', () => {
    expect(claimChallengeView('a', 1_000)).toBe(true);
    expect(claimChallengeView('a', 1_000 + VIEW_DEDUPE_WINDOW_MS)).toBe(true);
  });

  it('다른 공고는 따로 센다', () => {
    expect(claimChallengeView('a', 1_000)).toBe(true);
    expect(claimChallengeView('b', 1_000)).toBe(true);
  });

  it('만료된 항목은 저장소에서 지운다', () => {
    claimChallengeView('old', 0);
    claimChallengeView('new', VIEW_DEDUPE_WINDOW_MS + 1);
    const log = JSON.parse(window.localStorage.getItem('semochal:challenge-views:v1') ?? '{}');
    expect(Object.keys(log)).toEqual(['new']);
  });

  it('저장된 값이 깨져 있으면 무시하고 기록한다', () => {
    window.localStorage.setItem('semochal:challenge-views:v1', '{not json');
    expect(claimChallengeView('a', 1_000)).toBe(true);
  });
});
