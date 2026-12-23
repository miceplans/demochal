export type AdPreviewView = 'mobile' | 'pc';
export type AdPlacement = 'hero' | 'gallery';
/** 이미지 대신 공모전 카드를 노출하는 위치. */
export type AdContestPlacement = 'recommend' | 'explore';
/** 판매하는 노출 위치 전체. */
export type AdProductPlacement = AdPlacement | AdContestPlacement;
export type AdPeriodUnit = 'day' | 'week' | 'month';
export type AdPeriodPrices = Record<AdPeriodUnit, number>;

/** 판매하는 광고 기간. 일수는 서버(server/src/modules/ads/ad-period.ts AD_PERIOD_DAYS)와 맞춘다. */
export const AD_PERIODS: readonly { value: AdPeriodUnit; label: string; days: number }[] = [
  { value: 'day', label: '하루', days: 1 },
  { value: 'week', label: '일주일', days: 7 },
  { value: 'month', label: '한 달', days: 30 },
];

/** 홍보 옵션에 쓸 이미지·자료를 받는 주소. */
export const PROMOTION_EMAIL = 'mice@miceplans.com';
/** 추가 홍보 옵션. 가격은 서버(server/src/modules/ads/ad-period.ts *_PROMOTION_PRICE)와 맞춘다. */
export const AD_PROMOTIONS = [
  {
    key: 'snsPromotion',
    name: 'SNS 홍보',
    label: 'SNS 홍보 추가(페이스북&인스타그램)',
    price: 300_000,
    description: '1회 업로드하며, 광고 기간이 끝나도 계속 게시됩니다.',
    material: '업로드할 이미지는',
  },
  {
    key: 'blogPromotion',
    name: '블로그 홍보',
    label: '블로그 홍보 추가',
    price: 100_000,
    description: '세모챌 블로그에 홍보 글을 1회 올려 드립니다.',
    material: '홍보 자료와 글은',
  },
] as const;
export type AdPromotionKey = (typeof AD_PROMOTIONS)[number]['key'];

export function isContestPlacement(placement: string): placement is AdContestPlacement {
  return placement === 'recommend' || placement === 'explore';
}

export function periodPrices(product: {
  dailyPrice: number;
  weeklyPrice: number;
  monthlyPrice: number;
}): AdPeriodPrices {
  return { day: product.dailyPrice, week: product.weeklyPrice, month: product.monthlyPrice };
}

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

/** 신청 화면에서 고를 수 있는 광고 자리. */
export type AdSlotPlacement = 'hero' | AdContestPlacement;
type SlotRect = { top: string; left: string; width: string; height: string };
type AdScreen = {
  title: string;
  image: Record<AdPreviewView, string>;
  slots: { placement: AdSlotPlacement; rect: Record<AdPreviewView, SlotRect> }[];
};

export const PREVIEW_WIDTH: Record<AdPreviewView, number> = { pc: 1200, mobile: 358 };

// 실제 화면에서 광고 자리만 회색으로 비운 이미지와, 이미지 안에서 그 회색 칸이 놓인 자리.
// 이미지를 바꾸면 rect도 함께 맞춘다.
export const AD_SCREENS: readonly AdScreen[] = [
  {
    title: '메인페이지',
    image: {
      pc: '/assets/ads/slots-home-pc.webp',
      mobile: '/assets/ads/slots-home-mobile.webp',
    },
    slots: [
      {
        placement: 'hero',
        rect: {
          pc: { top: '14.36%', left: '21.46%', width: '57.07%', height: '16.06%' },
          mobile: { top: '10.82%', left: '0%', width: '100%', height: '10.13%' },
        },
      },
      {
        placement: 'recommend',
        rect: {
          pc: { top: '53.45%', left: '7.92%', width: '20.68%', height: '34.62%' },
          mobile: { top: '35.49%', left: '4.1%', width: '44.87%', height: '26.87%' },
        },
      },
    ],
  },
  {
    title: '전체 챌린지',
    image: {
      pc: '/assets/ads/slots-explore-pc.webp',
      mobile: '/assets/ads/slots-explore-mobile.webp',
    },
    slots: [
      {
        placement: 'explore',
        rect: {
          pc: { top: '51.21%', left: '76.14%', width: '15.09%', height: '25.3%' },
          mobile: { top: '56.26%', left: '51.03%', width: '44.87%', height: '30.14%' },
        },
      },
    ],
  },
];

// fallbackPrices는 서버 기본 상품(server/src/modules/ads/ads.service.ts DEFAULT_PRODUCTS)과
// 맞춘다. 상품 조회 전이나 실패 시에만 쓰인다.
export const adInfo: Record<AdSlotPlacement, { name: string; fallbackPrices: AdPeriodPrices }> = {
  hero: {
    name: '메인 상단 배너',
    fallbackPrices: { day: 100_000, week: 600_000, month: 2_000_000 },
  },
  recommend: {
    name: 'AI 추천 첫 번째 카드',
    fallbackPrices: { day: 50_000, week: 300_000, month: 1_000_000 },
  },
  explore: {
    name: '전체 챌린지 첫 줄',
    fallbackPrices: { day: 30_000, week: 180_000, month: 600_000 },
  },
};
