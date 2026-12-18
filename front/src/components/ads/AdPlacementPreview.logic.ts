import { generated } from '@semochal/api-client';

export type AdPreviewView = 'mobile' | 'pc';
export type AdPlacement = 'hero' | 'gallery';
/** 판매하는 노출 위치 전체. recommend는 이미지 대신 공모전을 노출한다. */
export type AdProductPlacement = AdPlacement | 'recommend';

const artwork = {
  pc: { width: 1200, background: '/assets/pc-screen.webp' },
  mobile: { width: 358, background: '/assets/mobile-screen.webp' },
} as const;

// 업로드 크롭 프레임은 각 뷰가 실제 홈에서 광고를 노출하는 비율과 같아야 한다 —
// AdCarousel의 히어로·갤러리 레이아웃(히어로 PC 822:193·모바일 3.5:1, 갤러리 315:190·240:145)과 동기화한다.
export const HERO_CROP_SPEC = {
  pc: { aspectRatio: 822 / 193, previewWidth: 822 },
  mobile: { aspectRatio: 3.5, previewWidth: 350 },
} as const;
export const GALLERY_CROP_SPEC = {
  pc: { aspectRatio: 315 / 190, previewWidth: 315 },
  mobile: { aspectRatio: 240 / 145, previewWidth: 240 },
} as const;

// 배경 이미지(artwork) 안에서 'AI 추천' 첫 카드가 놓인 자리. 배경 이미지를 바꾸면 함께 맞춘다.
export const RECOMMEND_SLOT_RECT = {
  pc: { top: '13.4%', left: 0, width: '34.8%', height: '38.2%' },
  mobile: { top: '4.3%', left: 0, width: '49.6%', height: '26.4%' },
} as const;

type PreviewAd = {
  src: string;
  alt: string;
  type?: 'image' | 'video';
};

function toPreviewAds(
  response: Awaited<ReturnType<typeof generated.listPublicAds>> | undefined,
): PreviewAd[] | undefined {
  if (response?.status !== 200 || response.data.length === 0) return undefined;
  return response.data.map((ad) => ({ src: ad.imageUrl, alt: ad.title }));
}

// fallbackPrice는 서버 기본 상품(server/src/modules/ads/ads.service.ts DEFAULT_PRODUCTS)의
// dailyPrice와 맞춘다. 상품 조회 전이나 실패 시에만 쓰인다.
const adInfo = {
  hero: { name: '홈 상단 배너 광고', fallbackPrice: 100000 },
  gallery: { name: '홈 중간 이미지 광고', fallbackPrice: 50000 },
  recommend: { name: 'AI 추천 맨 앞 공모전 광고', fallbackPrice: 50000 },
} as const;

export { artwork, toPreviewAds };
export { adInfo };
