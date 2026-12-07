import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PeopleBanners } from './PeopleBanners';

describe('PeopleBanners', () => {
  afterEach(() => cleanup());

  it('"지금 사용하기"는 나와 맞는 사람 찾기 페이지로 이동하는 링크다', () => {
    render(<PeopleBanners />);
    const link = screen.getByRole('link', { name: '지금 사용하기' });
    expect(link.getAttribute('href')).toBe('/people/match');
  });

  it('공모전 추천 배너는 합격확률순 공모전 탐색으로 이동한다', () => {
    render(<PeopleBanners />);
    const link = screen.getByRole('link', { name: '합격 확률 높은 공모전 추천' });
    expect(link.getAttribute('href')).toBe('/explore?sort=passRate');
  });
});
