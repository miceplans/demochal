import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mobile, mobileFontSize } from './design';
import { textStyle } from './typography';

describe('mobileFontSize', () => {
  it('데스크톱 fallback 0px와 모바일 +1px 스위치를 함께 쓰는 calc를 만든다', () => {
    expect(mobileFontSize(14)).toBe('calc(14px + var(--mobile-font-bump, 0px))');
    expect(mobileFontSize(11.6)).toBe('calc(11.6px + var(--mobile-font-bump, 0px))');
  });

  it('모바일 브레이크포인트와 같은 480px 기준이다', () => {
    expect(mobile).toBe('@media (max-width: 480px)');
  });
});

describe('모바일 +1px 메커니즘', () => {
  it('globals.css가 480px 미디어쿼리에서 --mobile-font-bump를 1px로 올린다', () => {
    // 이 블록이 사라지면 데스크톱/모바일 모두 fallback 0px로 동작해 기능이 조용히 꺼진다.
    const css = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(css).toMatch(/@media \(max-width: 480px\)\s*\{[^}]*--mobile-font-bump:\s*1px/);
  });

  it('textStyle 토큰이 mobileFontSize를 거쳐 calc 값을 낸다', () => {
    expect(textStyle.body.fontSize).toBe('calc(16px + var(--mobile-font-bump, 0px))');
    expect(textStyle.mBodyText.fontSize).toBe('calc(17px + var(--mobile-font-bump, 0px))');
  });

  it('전역 타이포그래피 토큰은 최소 11px 이상이며 본문·보조 텍스트가 한 단계 커졌다', () => {
    for (const [name, token] of Object.entries(textStyle)) {
      const px = Number(token.fontSize.match(/^calc\((\d+(?:\.\d+)?)px/)?.[1]);
      expect(Number.isFinite(px), `${name} fontSize`).toBe(true);
      expect(px, `${name} min font size`).toBeGreaterThanOrEqual(11);
    }
    expect(textStyle.bodySmall.fontSize).toBe('calc(15px + var(--mobile-font-bump, 0px))');
    expect(textStyle.caption.fontSize).toBe('calc(14px + var(--mobile-font-bump, 0px))');
    expect(textStyle.metaText.fontSize).toBe('calc(13px + var(--mobile-font-bump, 0px))');
    expect(textStyle.finePrint.fontSize).toBe('calc(12px + var(--mobile-font-bump, 0px))');
    expect(textStyle.display.fontSize).toBe('calc(26px + var(--mobile-font-bump, 0px))');
  });
});
