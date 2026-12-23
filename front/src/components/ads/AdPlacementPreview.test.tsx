import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GALLERY_LAYOUT, HERO_VIEWPORT_STYLE, MOBILE_HERO_LAYOUT, SLIDE_WIDTH } from './AdCarousel';
import { AdPlacementPreview, GALLERY_CROP_SPEC, HERO_CROP_SPEC } from './AdPlacementPreview';

describe('AdPlacementPreview', () => {
  afterEach(() => cleanup());

  it.each(['pc', 'mobile'] as const)('%s 뷰에서 광고 자리 세 곳을 눌러 신청한다', (view) => {
    const onSelect = vi.fn();
    render(<AdPlacementPreview view={view} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: '메인 상단 배너 광고 신청' }));
    fireEvent.click(screen.getByRole('button', { name: 'AI 추천 첫 번째 카드 광고 신청' }));
    fireEvent.click(screen.getByRole('button', { name: '전체 챌린지 첫 줄 광고 신청' }));

    expect(onSelect.mock.calls).toEqual([['hero'], ['recommend'], ['explore']]);
  });

  it('각 자리에 하루·일주일·한 달 가격을 서버 값으로 보여준다', () => {
    render(
      <AdPlacementPreview
        view="pc"
        onSelect={() => {}}
        prices={{ explore: { day: 11_000, week: 66_000, month: 220_000 } }}
      />,
    );

    const slot = screen.getByRole('button', { name: '전체 챌린지 첫 줄 광고 신청' });
    expect(slot.textContent).toContain('하루11,000원');
    expect(slot.textContent).toContain('일주일66,000원');
    expect(slot.textContent).toContain('한 달220,000원');
  });

  it('업로드 모드에서는 상단 배너 자리만 업로더로 바뀐다', () => {
    const { container } = render(
      <AdPlacementPreview view="pc" onSelect={() => {}} uploadPlacement="hero" processing />,
    );

    expect(container.querySelectorAll('input[type="file"]')).toHaveLength(1);
    expect(screen.getByText('이미지 처리 중...')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '메인 상단 배너 광고 신청' })).toBeNull();
    expect(screen.getByRole('button', { name: '전체 챌린지 첫 줄 광고 신청' })).toBeTruthy();
  });

  it('업로드한 이미지와 고른 공모전을 해당 자리에만 보여준다', () => {
    render(
      <AdPlacementPreview
        view="pc"
        onSelect={() => {}}
        uploadedImages={{ hero: 'blob:hero' }}
        selectedContest={{ placement: 'explore', title: '내 공모전', imageUrl: 'https://cdn/x' }}
      />,
    );

    expect(screen.getByAltText('업로드한 광고 이미지').getAttribute('src')).toBe('blob:hero');
    expect(
      screen
        .getByRole('button', { name: '전체 챌린지 첫 줄 광고 신청' })
        .contains(screen.getByAltText('내 공모전')),
    ).toBe(true);
    expect(screen.getAllByAltText('내 공모전')).toHaveLength(1);
  });

  it('업로드 크롭 사양은 각 뷰의 실제 홈 노출 비율과 동기화돼 있다', () => {
    // 크롭 사양은 AdCarousel의 노출 레이아웃 상수와 직접 맞물려야 한다 — 어느 쪽이 바뀌면
    // 이 테스트가 실패해야 한다(리터럴 재서술 금지).
    const pcHeroHeight = Number.parseInt(HERO_VIEWPORT_STYLE.height, 10);
    expect(HERO_CROP_SPEC.mobile.aspectRatio).toBe(
      MOBILE_HERO_LAYOUT.width / MOBILE_HERO_LAYOUT.height,
    );
    expect(HERO_CROP_SPEC.mobile.previewWidth).toBe(MOBILE_HERO_LAYOUT.width);
    expect(HERO_CROP_SPEC.pc.aspectRatio).toBe(SLIDE_WIDTH.hero / pcHeroHeight);
    expect(HERO_CROP_SPEC.pc.previewWidth).toBe(SLIDE_WIDTH.hero);
    expect(GALLERY_CROP_SPEC.pc.aspectRatio).toBe(
      GALLERY_LAYOUT.pc.width / GALLERY_LAYOUT.pc.height,
    );
    expect(GALLERY_CROP_SPEC.pc.previewWidth).toBe(GALLERY_LAYOUT.pc.width);
    expect(GALLERY_CROP_SPEC.mobile.aspectRatio).toBe(
      GALLERY_LAYOUT.mobile.width / GALLERY_LAYOUT.mobile.height,
    );
    expect(GALLERY_CROP_SPEC.mobile.previewWidth).toBe(GALLERY_LAYOUT.mobile.width);
  });
});
