import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHALLENGE_THEMES } from '../../challenges/challenge-themes.js';
import { PROMOTION_COPIES, renderPromotionEmail } from './promotion-email.js';

const origin = 'https://www.semochall.com';

describe('renderPromotionEmail', () => {
  // finance·public-social은 화면 분야 목록에 없고 문구 파일에도 없다.
  it('covers every theme shown on the site exactly once', () => {
    expect(PROMOTION_COPIES.flatMap((copy) => copy.themes).sort()).toEqual(
      Object.keys(CHALLENGE_THEMES)
        .filter((theme) => !['finance', 'public-social'].includes(theme))
        .sort(),
    );
  });

  it('uses the copy of the given theme in the subject, html and text', () => {
    const email = renderPromotionEmail('it', origin);
    expect(email.subject).toBe(
      '(광고) [세모챌] 진행 중인 경진대회 공고, 세모챌에서 한 번 더 알려 보세요',
    );
    for (const body of [email.html, email.text]) {
      expect(body).toContain('현재 진행 중인 경진대회 공고를 확인하고,');
      expect(body).toContain('기술로 문제를 해결하고 싶은 개발자와 연구자들에게 소식을');
      expect(body).toContain('수신거부');
    }
    expect(email.html).not.toContain('{{');
  });

  it('references only images that exist in the front public directory', () => {
    const { html } = renderPromotionEmail('design', origin);
    const paths = [...html.matchAll(/https:\/\/www\.semochall\.com(\/assets\/[^"')]+)/g)];
    expect(paths.length).toBeGreaterThan(0);
    for (const [, path] of paths) {
      expect(
        existsSync(resolve(import.meta.dirname, `../../../../../front/public${path}`)),
        path,
      ).toBe(true);
    }
  });

  it('rejects an unknown theme', () => {
    expect(() => renderPromotionEmail('unknown', origin)).toThrow();
  });
});
