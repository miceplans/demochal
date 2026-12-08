import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { certificateBadges } from '@/components/my/Mypage';
import {
  AWARD_BADGE_GROUPS,
  awardBadgeImage,
  CERTIFICATE_BADGE_IMAGES,
  findAwardBadge,
} from './award-badges';

const all = AWARD_BADGE_GROUPS.flatMap(({ badges }) => badges);

describe('award badge catalog', () => {
  it('has unique labels and images', () => {
    expect(new Set(all.map((badge) => badge.label)).size).toBe(all.length);
    const images = [
      ...all.flatMap((badge) => (badge.image ? [badge.image] : [])),
      ...CERTIFICATE_BADGE_IMAGES.values(),
    ];
    expect(new Set(images).size).toBe(images.length);
  });

  it('ships an image file for every badge', () => {
    for (const badge of all) {
      if (!badge.image) continue;
      expect(existsSync(path.join(process.cwd(), 'public', badge.image)), badge.label).toBe(true);
    }
    for (const [label, image] of CERTIFICATE_BADGE_IMAGES) {
      expect(existsSync(path.join(process.cwd(), 'public', image)), label).toBe(true);
    }
  });

  it('gives every general certificate badge a medal image', () => {
    for (const label of certificateBadges) {
      expect(awardBadgeImage(label), label).toBeDefined();
      expect(findAwardBadge(label), label).toBeUndefined();
    }
    expect(awardBadgeImage('수상경력')).toBe('/assets/badges/award-career.webp');
  });

  it('finds badges by exact label only', () => {
    expect(findAwardBadge('대통령상')?.category).toBe('award');
    expect(findAwardBadge('10회 참가')?.category).toBe('participation');
    expect(findAwardBadge('대통령상 · 검토 중')).toBeUndefined();
    expect(findAwardBadge(undefined)).toBeUndefined();
    expect(awardBadgeImage('대상')).toBe('/assets/badges/grand-prize.webp');
    expect(awardBadgeImage('constructor')).toBeUndefined();
    expect(awardBadgeImage('자격증 · 검토 중')).toBeUndefined();
  });
});
