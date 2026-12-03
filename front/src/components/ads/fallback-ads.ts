import type { AdCarouselItem } from './AdCarousel';

// 광고 문의 배너 — 클릭 시 biz 도메인의 광고 문의(전화·입금 계좌) 안내로 이동한다.
// 메인 호스트의 /biz/* 경로는 proxy가 biz 오리진으로 리다이렉트한다.
const AD_INQUIRY_BANNER: AdCarouselItem = {
  src: '/assets/ads/ad-inquiry.webp',
  alt: '세모챌 홈 광고 문의 SEMO.BIZ 051-783-1170',
  href: '/biz/ad-inquiry',
};

// 상단(메인) 광고 1~3번 칸에 고정 노출하는 배너. 랜딩 URL은 받지 않아 클릭 이동이 없다.
const HERO_FEATURED_BANNERS: AdCarouselItem[] = [
  {
    src: '/assets/ads/home-hero-midibus.webp',
    alt: '연말 행사, 오프라인 현장을 넘어 온라인까지! 세미나·컨퍼런스 생중계는 미디버스로',
  },
  {
    src: '/assets/ads/home-hero-ixcloud.webp',
    alt: '2027년 클라우드 전환, IXcloud와 함께 준비하세요! 최대 3,000만 원 크레딧 지원',
  },
  {
    src: '/assets/ads/home-hero-aiffel.webp',
    alt: '아이펠 AI 취업의 첫 선택 LLM 엔지니어 0원 시작',
  },
];

// 기본 광고는 상단 1~3번을 고정 배너로, 나머지 칸을 광고 문의 배너로 채운다.
// 칸 수(상단 5, 중간 6)는 캐러셀·미리보기 페이저 구성을 유지하기 위해 그대로 둔다.
const HERO_SLOT_COUNT = 5;
const GALLERY_SLOT_COUNT = 6;

/**
 * 홈에 게재 중인 광고가 없거나 조회에 실패하면 보여주는 기본 광고 세트입니다.
 * 홈(HomePage)과 BIZ 콘솔의 광고 추가 미리보기(AdPlacementPreview)가 항상 같은
 * 목록을 보여주도록 여기서 단일 소스로 관리합니다.
 */
export const fallbackAds: Record<'hero' | 'gallery', AdCarouselItem[]> = {
  hero: [
    ...HERO_FEATURED_BANNERS.map((ad) => ({ ...ad })),
    ...Array.from({ length: HERO_SLOT_COUNT - HERO_FEATURED_BANNERS.length }, () => ({
      ...AD_INQUIRY_BANNER,
    })),
  ],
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

/**
 * 광고 추가 미리보기에 보여줄 슬롯 목록을 만든다. 실제 홈 노출 목록(없으면
 * fallback)과 같은 개수를 유지하고, 업로드한 이미지는 지정한 슬롯 하나만 교체한다.
 * 한 장을 올려도 나머지 슬롯이 기존 광고(부족하면 기본 광고)로 보여야 미리보기가 홈과 같다.
 */
export function buildPreviewAds(
  liveAds: AdCarouselItem[] | undefined,
  fallback: AdCarouselItem[],
  uploaded: AdCarouselItem | undefined,
  slotIndex = 0,
): AdCarouselItem[] {
  const base = fillWithFallback(liveAds, fallback);
  if (!uploaded) return base;
  // 업로드 시점에 선택한 칸에 결과를 표시한다. 범위를 벗어나면 첫 칸으로 낮춘다.
  const index = Math.min(Math.max(slotIndex, 0), base.length - 1);
  return base.map((ad, i) => (i === index ? uploaded : ad));
}
