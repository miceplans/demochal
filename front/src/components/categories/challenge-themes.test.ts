import { describe, expect, it } from 'vitest';
import { categories } from '@/data/user-design';
import { CHALLENGE_THEMES, findTheme, THEME_REDIRECTS } from './challenge-themes';

describe('CHALLENGE_THEMES', () => {
  it('공고 등록·탐색 필터의 분야 12개와 라벨·순서가 같다', () => {
    expect(CHALLENGE_THEMES).toHaveLength(12);
    expect(CHALLENGE_THEMES.map((theme) => theme.label)).toEqual(categories);
  });

  it('없어진 테마 주소는 남아 있는 테마로 보낸다', () => {
    for (const [slug, target] of Object.entries(THEME_REDIRECTS)) {
      expect(findTheme(slug)).toBeUndefined();
      expect(findTheme(target!)).toBeDefined();
    }
  });
});
