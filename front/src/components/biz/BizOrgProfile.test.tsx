import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BizOrgProfile } from './BizOrgProfile';

describe('BizOrgProfile', () => {
  afterEach(() => {
    cleanup();
  });
  beforeEach(() => vi.clearAllMocks());

  it('배너 편집 모드에서 파일 아이콘형 업로더를 보여준다', () => {
    render(
      <BizOrgProfile
        name="세모챌"
        bannerInput={<input type="file" aria-label="배너 이미지 선택" />}
      />,
    );
    expect(screen.getByText('파일 찾기')).not.toBeNull();
    expect(screen.getByText('파일 찾기').parentElement?.getAttribute('data-banner-uploader')).toBe(
      'true',
    );
    expect(
      screen.getByText('파일 찾기').closest('[data-has-banner]')?.getAttribute('data-has-banner'),
    ).toBe('false');
    expect(screen.queryByText('배경 이미지 추가')).toBeNull();
  });

  it('배너 이미지가 있어도 파일 아이콘형 업로더를 보여준다', () => {
    render(
      <BizOrgProfile
        name="세모챌"
        bannerUrl="https://cdn.example.com/banner.png"
        bannerInput={<input type="file" aria-label="배너 이미지 선택" />}
      />,
    );
    expect(screen.getByText('파일 찾기')).not.toBeNull();
    expect(screen.getByText('파일 찾기').parentElement?.getAttribute('data-banner-uploader')).toBe(
      'true',
    );
    expect(
      screen.getByText('파일 찾기').closest('[data-has-banner]')?.getAttribute('data-has-banner'),
    ).toBe('true');
    expect(screen.queryByText('배경 이미지 변경')).toBeNull();
  });

  it('읽기 전용 모드에는 업로더를 보여주지 않는다', () => {
    render(<BizOrgProfile name="세모챌" bannerUrl="https://cdn.example.com/banner.png" />);
    expect(screen.queryByText('파일 찾기')).toBeNull();
  });

  it('구글 지도를 그리지 않는다', () => {
    const { container } = render(<BizOrgProfile name="세모챌" address="서울시 강남구" />);
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByText('서울시 강남구')).toBeTruthy();
  });

  it('프사·기업명이 배너 이미지 위에 그려지도록 Identity가 포지션 레이어에 있다', () => {
    render(<BizOrgProfile name="세모챌" bannerUrl="https://cdn.example.com/banner.png" />);
    const identity = screen.getByText('세모챌').parentElement!;
    // 배너가 position 요소라 같은 레이어에서는 DOM 순서대로 Identity(프사)가 위에 올라야 한다.
    expect(getComputedStyle(identity).position).toBe('relative');
  });
});
