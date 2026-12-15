import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CategoryIconNav } from './CategoryIconNav';

describe('CategoryIconNav', () => {
  afterEach(cleanup);

  it('카테고리 링크 텍스트를 볼드로 표시하고 호버 시 타일 배경을 바꾼다', () => {
    render(<CategoryIconNav />);

    const itLink = screen.getByRole('link', { name: 'IT/과학' });
    expect(itLink.getAttribute('href')).toBe('/categories/it');

    const styleText = Array.from(document.querySelectorAll('style'))
      .map((style) => style.textContent ?? '')
      .join('\n');
    expect(styleText).toContain('font-weight:600');
    expect(styleText).toContain('background:#eaf3ff');
  });
});
