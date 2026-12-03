import { describe, expect, it } from 'vitest';
import { buildPreviewAds, fallbackAds, fillWithFallback } from './fallback-ads';

const live = [
  { src: 'a.webp', alt: 'A' },
  { src: 'b.webp', alt: 'B' },
  { src: 'c.webp', alt: 'C' },
];
const uploaded = { src: 'blob:uploaded', alt: '업로드한 광고 이미지' };

describe('buildPreviewAds', () => {
  it('노출 목록이 없거나 비어 있으면 fallback을 그대로 쓴다', () => {
    expect(buildPreviewAds(undefined, live, undefined)).toEqual(live);
    expect(buildPreviewAds([], live, undefined)).toEqual(live);
  });

  it('업로드가 없으면 노출 목록을 그대로 쓴다', () => {
    expect(buildPreviewAds(live, live, undefined)).toEqual(live);
  });

  it('노출 N개에 업로드하면 첫 슬롯만 교체하고 나머지는 노출 목록을 유지한다', () => {
    expect(buildPreviewAds(live, live, uploaded)).toEqual([uploaded, live[1], live[2]]);
  });

  it('노출 1개에 업로드하면 첫 슬롯만 교체하고 나머지는 기본 광고로 채운다', () => {
    expect(buildPreviewAds([live[0]], live, uploaded)).toEqual([uploaded, live[1], live[2]]);
  });
});

describe('fillWithFallback', () => {
  it('노출 광고가 없으면 기본 세트를 그대로 쓴다', () => {
    expect(fillWithFallback(undefined, live)).toEqual(live);
  });

  it('부족한 만큼 겹치지 않는 기본 광고로 채운다', () => {
    expect(fillWithFallback([live[1]], live)).toEqual([live[1], live[0], live[2]]);
  });

  it('기본 세트 수 이상이면 그대로 둔다', () => {
    expect(fillWithFallback(live, live.slice(0, 2))).toEqual(live);
  });
});

describe('fallbackAds', () => {
  it('상단 1~3번은 고정 배너, 나머지 상단·중간 칸은 광고 문의 배너로 채운다', () => {
    expect(fallbackAds.hero).toHaveLength(5);
    expect(fallbackAds.gallery).toHaveLength(6);
    expect(fallbackAds.hero.slice(0, 3).map((ad) => ad.src)).toEqual([
      '/assets/ads/home-hero-midibus.webp',
      '/assets/ads/home-hero-ixcloud.webp',
      '/assets/ads/home-hero-aiffel.webp',
    ]);
    for (const ad of [...fallbackAds.hero.slice(3), ...fallbackAds.gallery]) {
      expect(ad).toEqual({
        src: '/assets/ads/ad-inquiry.webp',
        alt: '세모챌 홈 광고 문의 SEMO.BIZ 051-783-1170',
        href: '/biz/ad-inquiry',
      });
    }
  });

  it('노출 광고가 부족하면 남은 칸을 기본 세트 앞쪽부터 채운다', () => {
    const filled = fillWithFallback([live[0]], fallbackAds.hero);
    expect(filled).toHaveLength(5);
    expect(filled[0]).toBe(live[0]);
    expect(filled.slice(1)).toEqual(fallbackAds.hero.slice(0, 4));
  });
});
