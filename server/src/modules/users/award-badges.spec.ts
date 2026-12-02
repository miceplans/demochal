import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AWARD_BADGE_LABELS } from './award-badges.js';

// 프론트 카탈로그에만 라벨이 추가되면 PATCH /users/me로 승인 없이 자가 부여가 가능해지므로 두 목록을 맞춘다.
const frontCatalog = fileURLToPath(
  new URL('../../../../front/src/data/award-badges.ts', import.meta.url),
);

describe('AWARD_BADGE_LABELS', () => {
  it('matches the front award badge catalog', () => {
    const source = readFileSync(frontCatalog, 'utf8');
    const frontLabels = [...source.matchAll(/label: '([^']+)'/g)].map((match) => match[1]);

    expect(frontLabels.length).toBeGreaterThan(0);
    expect(new Set(frontLabels)).toEqual(new Set(AWARD_BADGE_LABELS));
    expect(frontLabels).toHaveLength(AWARD_BADGE_LABELS.size);
  });
});
