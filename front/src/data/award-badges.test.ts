import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AWARD_BADGE_GROUPS, awardBadgeImage, findAwardBadge } from './award-badges';

const all = AWARD_BADGE_GROUPS.flatMap(({ badges }) => badges);

describe('award badge catalog', () => {
  it('has unique labels and images', () => {
    expect(new Set(all.map((badge) => badge.label)).size).toBe(all.length);
    const images = all.flatMap((badge) => (badge.image ? [badge.image] : []));
    expect(new Set(images).size).toBe(images.length);
  });

  it('ships an image file for every badge', () => {
    for (const badge of all) {
      if (!badge.image) continue;
      expect(existsSync(path.join(process.cwd(), 'public', badge.image)), badge.label).toBe(true);
    }
  });

  it('finds badges by exact label only', () => {
    expect(findAwardBadge('대통령상')?.category).toBe('award');
    expect(findAwardBadge('10회 참가')?.category).toBe('participation');
    expect(findAwardBadge('대통령상 · 검토 중')).toBeUndefined();
    expect(findAwardBadge(undefined)).toBeUndefined();
    expect(awardBadgeImage('대상')).toBe('/assets/badges/grand-prize.webp');
    expect(awardBadgeImage('자격증')).toBeUndefined();
  });
});
