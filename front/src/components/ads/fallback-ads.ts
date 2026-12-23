import type { AdCarouselItem } from './AdCarousel';

// 광고 문의 배너 — 클릭 시 biz 도메인의 광고 문의(전화·입금 계좌) 안내로 이동한다.
// 메인 호스트의 /biz/* 경로는 proxy가 biz 오리진으로 리다이렉트한다.
const AD_INQUIRY_BANNER: AdCarouselItem = {
  src: '/assets/ads/ad-inquiry.webp',
  alt: '세모챌 홈 광고 문의 SEMO.BIZ 051-783-1170',
  href: '/biz/ad-inquiry',
};

// 기본 광고는 상단·중간 모든 칸을 광고 문의 배너로 채운다. 칸 수(상단 5, 중간 6)는
// 캐러셀·미리보기 페이저 구성을 유지하기 위해 그대로 둔다.
const HERO_SLOT_COUNT = 5;
const GALLERY_SLOT_COUNT = 6;

/**
 * 홈 중간 광고(gallery) 섹션 노출 여부. 다시 노출하려면 true로 바꾼다.
 */
export const HOME_GALLERY_AD_VISIBLE = false;

/**
 * 홈에 게재 중인 광고가 없거나 조회에 실패하면 보여주는 기본 광고 세트입니다.
 */
export const fallbackAds: Record<'hero' | 'gallery', AdCarouselItem[]> = {
  hero: Array.from({ length: HERO_SLOT_COUNT }, () => ({ ...AD_INQUIRY_BANNER })),
  gallery: Array.from({ length: GALLERY_SLOT_COUNT }, () => ({ ...AD_INQUIRY_BANNER })),
};

/**
 * 게재 중인 광고가 기본 세트보다 적으면 부족한 만큼 기본 광고로 채운다. 한 장만
 * 게재돼도 캐러셀 양옆에 같은 광고가 복제돼 전부 똑같이 보이는 일을 막는다.
 * 게재 광고가 없으면 기본 세트를 그대로 쓴다.
 */
export function fillWithFallback(
  liveAds: AdCarouselItem[] | undefined,
  fallback: AdCarouselItem[],
): AdCarouselItem[] {
  if (!liveAds || liveAds.length === 0) return fallback;
  const missing = fallback.length - liveAds.length;
  if (missing <= 0) return liveAds;
  const liveSrcs = new Set(liveAds.map((ad) => ad.src));
  const fillers = fallback.filter((ad) => !liveSrcs.has(ad.src)).slice(0, missing);
  return [...liveAds, ...fillers];
}
