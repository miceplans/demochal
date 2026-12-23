'use client';

import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { AdImageUploader } from './AdImageUploader';
import {
  AD_PERIODS,
  AD_SCREENS,
  adInfo,
  HERO_CROP_SPEC,
  PREVIEW_WIDTH,
} from './AdPlacementPreview.logic';
import type {
  AdContestPlacement,
  AdPeriodPrices,
  AdPlacement,
  AdPreviewView,
  AdProductPlacement,
  AdSlotPlacement,
} from './AdPlacementPreview.logic';

export { GALLERY_CROP_SPEC, HERO_CROP_SPEC } from './AdPlacementPreview.logic';
export type {
  AdContestPlacement,
  AdPlacement,
  AdPreviewView,
  AdProductPlacement,
} from './AdPlacementPreview.logic';

type Props = {
  view: AdPreviewView;
  /** 서버 광고 상품(`GET /ads/products`)의 기간별 가격. 없으면 fallbackPrices를 쓴다. */
  prices?: Partial<Record<AdProductPlacement, AdPeriodPrices>>;
  onSelect: (placement: AdProductPlacement) => void;
  uploadPlacement?: AdPlacement | null;
  uploadedImages?: Partial<Record<AdPlacement, string>>;
  onImagePicked?: (placement: AdPlacement, file: File) => void;
  processing?: boolean;
  /** 공모전 광고로 고른 공모전. 고른 자리에 미리 보여준다. */
  selectedContest?: {
    placement: AdContestPlacement;
    title: string;
    imageUrl?: string | null;
  } | null;
};

/** 광고 신청 화면: 실제 페이지의 광고 자리를 눌러 신청한다. */
export function AdPlacementPreview({
  view,
  prices,
  onSelect,
  uploadPlacement = null,
  uploadedImages = {},
  onImagePicked,
  processing = false,
  selectedContest = null,
}: Props) {
  const renderSlot = (placement: AdSlotPlacement) => {
    if (placement === 'hero' && uploadPlacement === 'hero') {
      return (
        <AdImageUploader
          compact
          aspectRatio={HERO_CROP_SPEC[view].aspectRatio}
          previewWidth={HERO_CROP_SPEC[view].previewWidth}
          busy={processing}
          onFileSelected={(file) => onImagePicked?.('hero', file)}
        />
      );
    }
    const { name, fallbackPrices } = adInfo[placement];
    const price = prices?.[placement] ?? fallbackPrices;
    const contest = selectedContest?.placement === placement ? selectedContest : null;
    const image = placement === 'hero' ? uploadedImages.hero : contest?.imageUrl;
    return (
      <SlotButton
        type="button"
        onClick={() => onSelect(placement)}
        aria-label={`${name} 광고 신청`}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다.
          <img src={image} alt={contest?.title ?? '업로드한 광고 이미지'} />
        ) : (
          <>
            <SlotName>{contest?.title ?? name}</SlotName>
            <PriceList $row={placement === 'hero'}>
              {AD_PERIODS.map(({ value, label }) => (
                <li key={value}>
                  <span>{label}</span>
                  <strong>{price[value].toLocaleString()}원</strong>
                </li>
              ))}
            </PriceList>
            <SlotAction>신청하기</SlotAction>
          </>
        )}
      </SlotButton>
    );
  };

  return (
    <Screens $view={view}>
      {AD_SCREENS.map((screen) => (
        <section key={screen.title} aria-label={`${screen.title} 광고 위치`}>
          <ScreenTitle>{screen.title}</ScreenTitle>
          <Canvas>
            {/* eslint-disable-next-line @next/next/no-img-element -- 광고 칸을 이미지 비율(%)로 겹치므로 원본 비율 그대로 그린다. */}
            <img src={screen.image[view]} alt="" />
            {screen.slots.map(({ placement, rect }) => (
              <Slot key={placement} style={rect[view]}>
                {renderSlot(placement)}
              </Slot>
            ))}
          </Canvas>
        </section>
      ))}
    </Screens>
  );
}

const Screens = styled('div', { shouldForwardProp: (prop) => prop !== '$view' })<{
  $view: AdPreviewView;
}>(({ $view }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: 48,
  width: `min(100%, ${PREVIEW_WIDTH[$view]}px)`,
}));
const ScreenTitle = styled.h2({ margin: '0 0 12px', color: c.gray900, ...textStyle.h2_2 });
const Canvas = styled.div({
  position: 'relative',
  overflow: 'hidden',
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 12,
  '& > img': { display: 'block', width: '100%', height: 'auto', userSelect: 'none' },
});
const Slot = styled.div({ position: 'absolute', containerType: 'inline-size' });
const SlotButton = styled.button({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  width: '100%',
  height: '100%',
  padding: 10,
  overflow: 'hidden',
  border: `1.5px solid ${c.primary}`,
  borderRadius: 8,
  background: c.paleBlue,
  color: c.gray900,
  cursor: 'pointer',
  transition: 'background 180ms ease',
  '&:hover': { background: c.lightBlue },
  '&:focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: -2 },
  '& > img': {
    display: 'block',
    width: '100%',
    height: '100%',
    borderRadius: 4,
    objectFit: 'cover',
  },
});
const SlotName = styled.span({ ...textStyle.subtitle, overflowWrap: 'anywhere' });
const SlotAction = styled.span({
  padding: '5px 14px',
  borderRadius: 999,
  background: c.primary,
  color: c.white,
  ...textStyle.label,
});
const PriceList = styled('ul', { shouldForwardProp: (prop) => prop !== '$row' })<{
  $row: boolean;
}>(({ $row }) => ({
  display: 'flex',
  flexDirection: $row ? 'row' : 'column',
  justifyContent: 'center',
  gap: $row ? 24 : 6,
  margin: 0,
  padding: 0,
  width: '100%',
  listStyle: 'none',
  ...textStyle.metaText,
  li: {
    display: 'flex',
    flexDirection: $row ? 'column' : 'row',
    alignItems: 'center',
    justifyContent: $row ? 'center' : 'space-between',
    gap: $row ? 2 : 8,
    whiteSpace: 'nowrap',
  },
  span: { color: c.gray700 },
  // 한 줄 배치는 낮은 배너 칸이라, 좁아지면 신청하기 표시를 뺀다.
  // 모바일 배너 칸처럼 좁으면 세 가격이 한 줄에 들어가게 간격만 줄인다.
  '@container (max-width: 400px)': $row ? { gap: 12, '& + span': { display: 'none' } } : {},
}));
