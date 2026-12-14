import { describe, expect, it } from 'vitest';
import { CHALLENGE_THEMES, HOME_CATEGORY_THEMES } from './challenge-themes';

describe('HOME_CATEGORY_THEMES', () => {
  it('홈 아이콘 줄은 대외활동·강연을 빼고 나머지 테마를 표시 순서대로 노출한다', () => {
    const slugs = HOME_CATEGORY_THEMES.map((theme) => theme.slug);
    expect(slugs).toHaveLength(12);
    expect(slugs).not.toContain('extracurricular');
    expect(slugs).not.toContain('lecture');
    expect(slugs).toEqual(
      CHALLENGE_THEMES.map((theme) => theme.slug).filter(
        (slug) => slug !== 'extracurricular' && slug !== 'lecture',
      ),
    );
  });
});
