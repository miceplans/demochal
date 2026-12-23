'use client';

import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { colors as c, shadows, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { desktopContests, teams } from '@/data/user-design';
import { Dropdown } from '@/components/ui/Dropdown';
import { ContestCard } from '@/components/contests/ContestCard';
import { TeamCard } from '@/components/teams/TeamCard';
import { GALLERY_CROP_SPEC, HERO_CROP_SPEC } from '@/components/ads/AdPlacementPreview';
import { AD_PERIODS, type AdPeriodUnit } from '@/components/ads/AdPlacementPreview.logic';
import { MovingAds } from '@/components/ads/MovingAds';
import { LOCAL_ERROR_TOAST_META, useToast } from '@/components/common/Toast';
import { useAdminHref } from './AdminShell';
import { ScrollRail } from '@/components/ui/ScrollRail';

type PreviewView = 'mobile' | 'pc';
// 이 화면에서 단가를 고치는 광고 자리.
type PricingSlot = 'hero' | 'recommend' | 'explore';
const SLOT_LABEL: Record<PricingSlot, { short: string; product: string }> = {
  hero: { short: '빅배너', product: '홈 상단 배너' },
  recommend: { short: 'AI 추천 맨 앞 공모전', product: 'AI 추천 맨 앞 공모전' },
  explore: { short: '전체 챌린지 첫 줄 공모전', product: '전체 챌린지 첫 줄 공모전' },
};

const HERO_IMAGE = '/assets/figma-ads/home-hero.png';
const GALLERY_IMAGE = '/assets/figma-ads/home-gallery.webp';
const AD_COUNT = 5;
const AD_INTERVAL = 5000;

// 목업 광고 영역의 비율은 실제 홈 노출 비율과 같아야 한다 — 업로드 크롭 사양인
// HERO_CROP_SPEC/GALLERY_CROP_SPEC(#754 계약)에서 치수를 유도해 어긋남을 막는다(#759).
export const PRICING_MOCK_LAYOUT = {
  pc: {
    heroCard: { width: 1043, height: Math.round(1043 / HERO_CROP_SPEC.pc.aspectRatio) },
    galleryItem: { width: 298, height: Math.round(298 / GALLERY_CROP_SPEC.pc.aspectRatio) },
  },
  mobile: {
    heroCard: { width: 358, height: Math.round(358 / HERO_CROP_SPEC.mobile.aspectRatio) },
    galleryItem: { width: 122, height: Math.round(122 / GALLERY_CROP_SPEC.mobile.aspectRatio) },
  },
} as const;
// 상세 다이얼로그 썸네일은 다이얼로그 최대 폭(606)에서 좌우 패딩(30 × 2)을 뺀 폭의 히어로 비율을 쓴다.
export const PRICING_DIALOG_THUMB = {
  width: 546,
  height: Math.round(546 / HERO_CROP_SPEC.pc.aspectRatio),
} as const;
const PC_HERO_CARD = PRICING_MOCK_LAYOUT.pc.heroCard.width;
const PC_HERO_GAP = 60;
const PC_HERO_STEP = PC_HERO_CARD + PC_HERO_GAP;
const PC_GALLERY_ITEM = PRICING_MOCK_LAYOUT.pc.galleryItem.width;
const PC_GALLERY_GAP = 32;
const PC_GALLERY_STEP = PC_GALLERY_ITEM + PC_GALLERY_GAP;
const MOBILE_GALLERY_ITEM = PRICING_MOCK_LAYOUT.mobile.galleryItem.width;
const MOBILE_GALLERY_GAP = 12;
const MOBILE_GALLERY_STEP = MOBILE_GALLERY_ITEM + MOBILE_GALLERY_GAP;

const Screen = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 32,
  width: '100%',
});
const Notice = styled.p({
  alignSelf: 'center',
  width: 'min(100%, 1220px)',
  margin: 0,
  ...textStyle.caption,
  color: c.gray500,
});

const ViewSwitch = styled.div({
  display: 'flex',
  width: 'min(100%, 1220px)',
  justifyContent: 'flex-end',
});
const ViewSwitchGroup = styled.div({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '6px 20px',
  background: c.white,
  borderRadius: 6,
});
const ViewButton = styled('button', { shouldForwardProp: (prop) => prop !== 'active' })<{
  active: boolean;
}>(({ active }) => ({
  border: 0,
  borderRadius: 6,
  padding: '10px 20px',
  background: active ? c.primary : 'transparent',
  color: active ? c.white : c.gray900,
  cursor: 'pointer',
  ...textStyle.subtitle,
}));

const PreviewStage = styled.div({
  position: 'relative',
  display: 'flex',
  justifyContent: 'center',
  width: '100%',
});

const PcMock = styled.div({
  width: 'min(100%, 1220px)',
  display: 'flex',
  flexDirection: 'column',
  gap: 60,
});
const MobileMock = styled.div({
  width: 'min(100%, 358px)',
  display: 'flex',
  flexDirection: 'column',
  gap: 32,
});

const HeroViewport = styled.div({ overflow: 'hidden' });
const CenterRail = styled('div', {
  shouldForwardProp: (prop) =>
    prop !== 'index' &&
    prop !== 'animate' &&
    prop !== 'step' &&
    prop !== 'itemWidth' &&
    prop !== 'gap',
})<{
  index: number;
  animate: boolean;
  step: number;
  itemWidth: number;
  gap: number;
}>(({ index, animate, step, itemWidth, gap }) => ({
  display: 'flex',
  gap,
  marginLeft: '50%',
  '& > *': { flex: `0 0 ${itemWidth}px` },
  transform: `translateX(${-index * step - itemWidth / 2}px)`,
  transition: animate ? 'transform 420ms ease' : 'none',
}));
const MobileHeroRail = styled('div', {
  shouldForwardProp: (prop) => prop !== 'index' && prop !== 'animate',
})<{ index: number; animate: boolean }>(({ index, animate }) => ({
  display: 'flex',
  '& > *': { flex: '0 0 100%' },
  transform: `translateX(-${index * 100}%)`,
  transition: animate ? 'transform 420ms ease' : 'none',
}));

const HeroCard = styled('button', { shouldForwardProp: (prop) => prop !== 'compact' })<{
  compact?: boolean;
}>(({ compact }) => ({
  position: 'relative',
  display: 'flex',
  width: '100%',
  height: compact
    ? PRICING_MOCK_LAYOUT.mobile.heroCard.height
    : PRICING_MOCK_LAYOUT.pc.heroCard.height,
  padding: compact ? 16 : 20,
  flexDirection: 'column',
  justifyContent: 'flex-end',
  gap: compact ? 6 : 16,
  border: 0,
  borderRadius: 12,
  cursor: 'pointer',
  textAlign: 'left',
  backgroundImage: `linear-gradient(180deg, transparent 0%, ${c.white} 100%), url(${HERO_IMAGE})`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  transition: 'box-shadow 180ms ease',
  '&:hover': { boxShadow: shadows.cardHover },
  '&:focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: 3 },
}));
const HeroLabel = styled('span', { shouldForwardProp: (prop) => prop !== 'compact' })<{
  compact?: boolean;
}>(({ compact }) => ({
  fontSize: compact ? mobileFontSize(14) : mobileFontSize(24),
  fontWeight: 400,
  lineHeight: 1.3,
  color: c.gray900,
}));
const HeroPrice = styled('strong', { shouldForwardProp: (prop) => prop !== 'compact' })<{
  compact?: boolean;
}>(({ compact }) => ({
  fontSize: compact ? mobileFontSize(28) : mobileFontSize(48),
  fontWeight: 600,
  lineHeight: 1.3,
  letterSpacing: '-0.01em',
  color: c.gray900,
}));

const Pager = styled.div({ display: 'flex', justifyContent: 'center', gap: 6, marginTop: 10 });
const Dot = styled('button', { shouldForwardProp: (prop) => prop !== 'active' })<{
  active: boolean;
}>(({ active }) => ({
  width: active ? 18 : 6,
  height: 6,
  padding: 0,
  border: 0,
  borderRadius: 99,
  background: active ? c.primary : c.gray200,
  cursor: 'pointer',
  transition: 'width 180ms ease, background 180ms ease',
  '&:focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: 2 },
}));

const StaticContent = styled.div({ pointerEvents: 'none' });
const Sections = styled.div({
  width: 'min(100%, 1200px)',
  alignSelf: 'center',
  display: 'flex',
  flexDirection: 'column',
  gap: 60,
});
const MobileBody = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 32,
  padding: '0 16px',
});
const SectionStack = styled.div({ display: 'flex', flexDirection: 'column', gap: 28 });
const FilterRow = styled.div({ display: 'flex', gap: 16 });
const Section = styled.section({ display: 'flex', flexDirection: 'column', gap: 16 });
const SectionHead = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
});
const SectionTitle = styled.h2({
  margin: 0,
  fontSize: mobileFontSize(18),
  fontWeight: 700,
  color: c.gray900,
});
const MoreLabel = styled.span({ ...textStyle.secondaryText, color: c.gray500 });

const Rail = styled.div({
  display: 'flex',
  gap: 16,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
  '& > *': { flex: '0 0 416px' },
});
const MobileRail = styled(Rail)({ '& > *': { flex: '0 0 240px' } });

// AI 추천 목록 첫 카드 자리. 나머지 목업 카드(StaticContent)와 달리 눌러서 단가를 고친다.
const RecommendCard = styled.button({
  display: 'flex',
  minHeight: 240,
  padding: 20,
  flexDirection: 'column',
  alignItems: 'flex-start',
  justifyContent: 'center',
  gap: 6,
  border: `2px dashed ${c.primary}`,
  borderRadius: 12,
  background: c.lightBlue,
  cursor: 'pointer',
  pointerEvents: 'auto',
  textAlign: 'left',
  '&:focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: -4 },
});

const GalleryViewport = styled.div({ overflow: 'hidden' });
const GalleryItem = styled.div({
  position: 'relative',
  height: PRICING_MOCK_LAYOUT.pc.galleryItem.height,
  borderRadius: 8,
  backgroundImage: `url(${GALLERY_IMAGE})`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
});
const MobileGalleryItem = styled(GalleryItem)({
  height: PRICING_MOCK_LAYOUT.mobile.galleryItem.height,
  borderRadius: 3,
});
const GalleryNumber = styled.span({
  position: 'absolute',
  top: 12,
  left: 12,
  padding: '4px 10px',
  borderRadius: 999,
  background: c.overlayDark,
  color: c.white,
  fontSize: mobileFontSize(13),
  fontWeight: 600,
});

const TeamGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: 16,
});
const TeamStack = styled.div({ display: 'flex', flexDirection: 'column', gap: 12 });

const Backdrop = styled.div({
  position: 'fixed',
  zIndex: 100,
  inset: 0,
  display: 'grid',
  placeItems: 'center',
  padding: 24,
  background: c.overlayScrim,
});
const Dialog = styled.div({
  width: 'min(100%, 606px)',
  padding: 30,
  borderRadius: 9,
  background: c.white,
  display: 'flex',
  flexDirection: 'column',
  gap: 15,
});
const DialogThumb = styled.div({
  width: '100%',
  height: PRICING_DIALOG_THUMB.height,
  borderRadius: 6,
  backgroundImage: `url(${HERO_IMAGE})`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
});
const DialogBody = styled.div({ display: 'flex', flexDirection: 'column', gap: 15 });
const DialogTitle = styled.h2({ margin: 0, ...textStyle.h1_2, color: c.gray900 });
const InfoRow = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
});
const InfoList = styled.div({ display: 'flex', flexDirection: 'column', gap: 8 });
const InfoItem = styled.div({ display: 'flex', alignItems: 'baseline' });
const InfoLabel = styled.span({
  display: 'inline-block',
  width: 80,
  ...textStyle.caption2,
  color: c.gray900,
});
const InfoValue = styled.span({ ...textStyle.caption, color: c.gray900 });
const ReportLink = styled(Link)({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '10px 12px',
  borderRadius: 6,
  background: c.primary,
  color: c.white,
  textDecoration: 'none',
  ...textStyle.mFeatureTitle,
});
const DialogActions = styled.div({ display: 'flex', gap: 15 });
const DialogButton = styled('button', { shouldForwardProp: (prop) => prop !== 'primary' })<{
  primary?: boolean;
}>(({ primary }) => ({
  flex: 1,
  height: 37,
  border: primary ? 0 : `0.5px solid ${c.gray200}`,
  borderRadius: 6,
  background: primary ? c.primary : c.white,
  color: primary ? c.white : c.gray900,
  cursor: 'pointer',
  ...(primary ? textStyle.mFeatureTitle : textStyle.overline),
}));
const ModalText = styled.p({ margin: 0, ...textStyle.caption, color: c.gray900 });
const PriceField = styled.div({
  display: 'flex',
  alignItems: 'center',
  overflow: 'hidden',
  height: 48,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  background: c.white,
  '&:focus-within': { borderColor: c.primary, boxShadow: `0 0 0 3px ${c.primary}20` },
});
const PriceInput = styled.input({
  width: '100%',
  minWidth: 0,
  height: '100%',
  padding: '0 14px',
  border: 0,
  outline: 0,
  color: c.gray900,
  background: 'transparent',
  ...textStyle.bodyLarge,
});
const Won = styled.span({ paddingRight: 14, color: c.gray500, ...textStyle.body });

const digitsOnly = (value: string) => value.replace(/[^0-9]/g, '');

function SectionHeading({ title }: { title: string }) {
  return (
    <SectionHead>
      <SectionTitle>{title}</SectionTitle>
      <MoreLabel>더보기 →</MoreLabel>
    </SectionHead>
  );
}

export function AdminAdPricingScreen() {
  const [view, setView] = useState<PreviewView>('pc');
  const [detailAd, setDetailAd] = useState<number | null>(null);
  const [detailSlot, setDetailSlot] = useState<PricingSlot>('hero');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<AdPeriodUnit, string>>({
    day: '',
    week: '',
    month: '',
  });
  const toast = useToast();
  const titleId = useId();
  const inputId = useId();
  const hrefOf = useAdminHref();

  const pricingQuery = generated.useGetAdPricing({ query: { meta: LOCAL_ERROR_TOAST_META } });
  const hero = pricingQuery.data?.data.find((item) => item.slot === 'hero');
  const recommend = pricingQuery.data?.data.find((item) => item.slot === 'recommend');
  const explore = pricingQuery.data?.data.find((item) => item.slot === 'explore');
  // 상세·수정 다이얼로그가 다루는 자리.
  const current = { hero, recommend, explore }[detailSlot];
  const priceLabel = (item: typeof hero) =>
    item
      ? `${(item.dailyPrice ?? 0).toLocaleString()}원`
      : pricingQuery.isError
        ? '단가 불러오기 실패'
        : '단가 확인 중';

  useEffect(() => {
    if (!pricingQuery.isError) return;
    toast.error('단가를 불러올 수 없어요. 잠시 후 다시 시도해주세요.');
    // isError는 재시도 후에도 true로 유지되므로, 실패마다 갱신되는 errorUpdatedAt으로 재실패 시 재알림
  }, [pricingQuery.isError, pricingQuery.errorUpdatedAt, toast]);

  const updatePricingMutation = generated.useUpdateAdPricing({
    mutation: {
      onSuccess: (_data, variables) => {
        const next = variables.data[0];
        pricingQuery.refetch();
        setDetailAd(null);
        toast.success(
          '광고비가 수정되었습니다',
          `${SLOT_LABEL[detailSlot].short} 하루 ${(next?.dailyPrice ?? 0).toLocaleString()}원 · 일주일 ${(next?.weeklyPrice ?? 0).toLocaleString()}원 · 한 달 ${(next?.monthlyPrice ?? 0).toLocaleString()}원`,
        );
      },
      onError: () => toast.error('광고비 수정 실패', '잠시 후 다시 시도해주세요'),
    },
  });

  const dialogOpen = detailAd !== null;
  useEffect(() => {
    if (!dialogOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (editing) setEditing(false);
        else setDetailAd(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dialogOpen, editing]);

  const openDetail = (adNumber: number, slot: PricingSlot = 'hero') => {
    setEditing(false);
    setDetailSlot(slot);
    setDetailAd(adNumber);
  };
  const startEditing = () => {
    setDraft({
      day: String(current?.dailyPrice ?? 0),
      week: String(current?.weeklyPrice ?? 0),
      month: String(current?.monthlyPrice ?? 0),
    });
    setEditing(true);
  };
  const savePrice = () => {
    if (updatePricingMutation.isPending) return;
    const next = {
      dailyPrice: Number(draft.day),
      weeklyPrice: Number(draft.week),
      monthlyPrice: Number(draft.month),
    };
    if (Object.values(next).some((price) => !Number.isFinite(price) || price <= 0)) {
      toast.error('광고비를 확인해주세요', '0원보다 큰 금액을 입력해 주세요');
      return;
    }
    updatePricingMutation.mutate({ data: [{ slot: detailSlot, ...next }] });
  };

  const renderDots = (activeIndex: number, label: string, goTo: (index: number) => void) => (
    <Pager aria-label={`${label} ${activeIndex + 1} / ${AD_COUNT}`} aria-live="polite">
      {Array.from({ length: AD_COUNT }, (_, index) => (
        <Dot
          key={index}
          type="button"
          active={activeIndex === index}
          aria-label={`${label} ${index + 1}번으로 이동`}
          aria-current={activeIndex === index}
          onClick={() => goTo(index)}
        />
      ))}
    </Pager>
  );

  const heroSlot = (adNumber: number, compact = false) => (
    <HeroCard
      type="button"
      compact={compact}
      onClick={() => openDetail(adNumber)}
      aria-label={`홈 상단 배너 광고 ${adNumber}번 자리`}
    >
      <HeroLabel compact={compact}>하루 광고비</HeroLabel>
      <HeroPrice compact={compact}>{priceLabel(hero)}</HeroPrice>
    </HeroCard>
  );

  const recommendSlot = (
    <RecommendCard
      type="button"
      onClick={() => openDetail(1, 'recommend')}
      aria-label="AI 추천 맨 앞 공모전 광고 자리"
    >
      <HeroLabel compact>맨 앞 공모전 · 하루 광고비</HeroLabel>
      <HeroPrice compact>{priceLabel(recommend)}</HeroPrice>
    </RecommendCard>
  );

  const exploreSlot = (
    <RecommendCard
      type="button"
      onClick={() => openDetail(1, 'explore')}
      aria-label="전체 챌린지 첫 줄 공모전 광고 자리"
    >
      <HeroLabel compact>첫 줄 맨 오른쪽 · 하루 광고비</HeroLabel>
      <HeroPrice compact>{priceLabel(explore)}</HeroPrice>
    </RecommendCard>
  );

  const railSlots = (loopIndexes: number[]) =>
    loopIndexes.map((item, position) => (
      <div key={`${item}-${position}`}>{heroSlot(item + 1)}</div>
    ));

  return (
    <Screen>
      <Notice>
        기존 광고 계약의 금액과 기간은 유지됩니다. 단가 변경 시 기존 계약자에게 안내하며, 변경된
        금액은 새 계약부터 적용됩니다.
      </Notice>
      <ViewSwitch>
        <ViewSwitchGroup role="tablist" aria-label="미리보기 화면 전환">
          <ViewButton
            type="button"
            role="tab"
            aria-selected={view === 'mobile'}
            active={view === 'mobile'}
            onClick={() => setView('mobile')}
          >
            모바일 뷰
          </ViewButton>
          <ViewButton
            type="button"
            role="tab"
            aria-selected={view === 'pc'}
            active={view === 'pc'}
            onClick={() => setView('pc')}
          >
            PC 뷰
          </ViewButton>
        </ViewSwitchGroup>
      </ViewSwitch>

      <PreviewStage>
        {view === 'pc' ? (
          <PcMock>
            <MovingAds ariaLabel="홈 상단 광고" itemCount={AD_COUNT} interval={AD_INTERVAL}>
              {({
                activeIndex,
                goTo,
                loopIndexes,
                railIndex,
                shouldAnimate,
                handleTransitionEnd,
              }) => (
                <div>
                  <HeroViewport>
                    <CenterRail
                      index={railIndex}
                      animate={shouldAnimate}
                      step={PC_HERO_STEP}
                      itemWidth={PC_HERO_CARD}
                      gap={PC_HERO_GAP}
                      onTransitionEnd={handleTransitionEnd}
                    >
                      {railSlots(loopIndexes)}
                    </CenterRail>
                  </HeroViewport>
                  {renderDots(activeIndex, '상단 광고', goTo)}
                </div>
              )}
            </MovingAds>
            <Sections>
              <StaticContent>
                <SectionStack>
                  <FilterRow>
                    <Dropdown
                      aria-label="분야"
                      size="S"
                      width={104}
                      placeholder="분야"
                      options={[
                        { value: '분야', label: '분야' },
                        { value: 'IT/SW', label: 'IT/SW' },
                        { value: '디자인', label: '디자인' },
                      ]}
                    />
                    <Dropdown
                      aria-label="연도"
                      size="S"
                      width={104}
                      placeholder="2025년"
                      options={[
                        { value: '2025년', label: '2025년' },
                        { value: '2024년', label: '2024년' },
                      ]}
                    />
                    <Dropdown
                      aria-label="수상등급"
                      size="S"
                      width={104}
                      placeholder="수상등급"
                      options={[
                        { value: '수상등급', label: '수상등급' },
                        { value: '대상', label: '대상' },
                        { value: '우수상', label: '우수상' },
                      ]}
                    />
                  </FilterRow>
                  <Section>
                    <SectionHeading title="지영님에게 맞는 AI 추천" />
                    <ScrollRail as={Rail} aria-label="지영님에게 맞는 AI 추천 목록">
                      {recommendSlot}
                      {desktopContests.slice(0, 5).map((contest) => (
                        <ContestCard key={contest.id} contest={contest} />
                      ))}
                    </ScrollRail>
                  </Section>
                  <Section>
                    <SectionHeading title="전체 챌린지" />
                    {exploreSlot}
                  </Section>
                  <Section>
                    <SectionHeading title="마감임박 D-7" />
                    <ScrollRail as={Rail} aria-label="마감임박 목록">
                      {desktopContests.slice(0, 6).map((contest) => (
                        <ContestCard key={`closing-${contest.id}`} contest={contest} />
                      ))}
                    </ScrollRail>
                  </Section>
                </SectionStack>
              </StaticContent>
              <MovingAds
                ariaLabel="홈 중간 이미지 광고"
                itemCount={AD_COUNT}
                interval={AD_INTERVAL}
              >
                {({
                  activeIndex,
                  goTo,
                  loopIndexes,
                  railIndex,
                  shouldAnimate,
                  handleTransitionEnd,
                }) => (
                  <div>
                    <GalleryViewport>
                      <CenterRail
                        index={railIndex}
                        animate={shouldAnimate}
                        step={PC_GALLERY_STEP}
                        itemWidth={PC_GALLERY_ITEM}
                        gap={PC_GALLERY_GAP}
                        onTransitionEnd={handleTransitionEnd}
                      >
                        {loopIndexes.map((item, position) => (
                          <GalleryItem key={`${item}-${position}`}>
                            <GalleryNumber>광고 {item + 1}</GalleryNumber>
                          </GalleryItem>
                        ))}
                      </CenterRail>
                    </GalleryViewport>
                    {renderDots(activeIndex, '중간 광고', goTo)}
                  </div>
                )}
              </MovingAds>
              <StaticContent>
                <TeamGrid>
                  {teams.slice(0, 3).map((team) => (
                    <TeamCard key={team.id} team={team} />
                  ))}
                </TeamGrid>
              </StaticContent>
            </Sections>
          </PcMock>
        ) : (
          <MobileMock>
            <MovingAds ariaLabel="홈 상단 광고" itemCount={AD_COUNT} interval={AD_INTERVAL}>
              {({
                activeIndex,
                goTo,
                loopIndexes,
                railIndex,
                shouldAnimate,
                handleTransitionEnd,
              }) => (
                <div>
                  <HeroViewport>
                    <MobileHeroRail
                      index={railIndex}
                      animate={shouldAnimate}
                      onTransitionEnd={handleTransitionEnd}
                    >
                      {loopIndexes.map((item, position) => (
                        <div key={`${item}-${position}`}>{heroSlot(item + 1, true)}</div>
                      ))}
                    </MobileHeroRail>
                  </HeroViewport>
                  {renderDots(activeIndex, '상단 광고', goTo)}
                </div>
              )}
            </MovingAds>
            <MobileBody>
              <StaticContent>
                <Section>
                  <SectionHeading title="지영님에게 맞는 AI 추천" />
                  <ScrollRail as={MobileRail} aria-label="지영님에게 맞는 AI 추천 목록">
                    {recommendSlot}
                    {desktopContests.slice(0, 5).map((contest) => (
                      <ContestCard key={contest.id} contest={contest} />
                    ))}
                  </ScrollRail>
                </Section>
                <Section>
                  <SectionHeading title="전체 챌린지" />
                  {exploreSlot}
                </Section>
                <Section>
                  <SectionHeading title="마감임박 D-7" />
                  <ScrollRail as={MobileRail} aria-label="마감임박 목록">
                    {desktopContests.slice(0, 6).map((contest) => (
                      <ContestCard key={`closing-${contest.id}`} contest={contest} />
                    ))}
                  </ScrollRail>
                </Section>
              </StaticContent>
              <MovingAds
                ariaLabel="홈 중간 이미지 광고"
                itemCount={AD_COUNT}
                interval={AD_INTERVAL}
              >
                {({
                  activeIndex,
                  goTo,
                  loopIndexes,
                  railIndex,
                  shouldAnimate,
                  handleTransitionEnd,
                }) => (
                  <div>
                    <GalleryViewport>
                      <CenterRail
                        index={railIndex}
                        animate={shouldAnimate}
                        step={MOBILE_GALLERY_STEP}
                        itemWidth={MOBILE_GALLERY_ITEM}
                        gap={MOBILE_GALLERY_GAP}
                        onTransitionEnd={handleTransitionEnd}
                      >
                        {loopIndexes.map((item, position) => (
                          <MobileGalleryItem key={`${item}-${position}`}>
                            <GalleryNumber>광고 {item + 1}</GalleryNumber>
                          </MobileGalleryItem>
                        ))}
                      </CenterRail>
                    </GalleryViewport>
                    {renderDots(activeIndex, '중간 광고', goTo)}
                  </div>
                )}
              </MovingAds>
              <StaticContent>
                <TeamStack>
                  {teams.slice(0, 3).map((team) => (
                    <TeamCard key={team.id} team={team} />
                  ))}
                </TeamStack>
              </StaticContent>
            </MobileBody>
          </MobileMock>
        )}
      </PreviewStage>

      {dialogOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <Backdrop
            role="presentation"
            onMouseDown={() => {
              if (editing) setEditing(false);
              else setDetailAd(null);
            }}
          >
            <Dialog
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              onMouseDown={(event) => event.stopPropagation()}
            >
              {editing ? (
                <DialogBody>
                  <DialogTitle id={titleId}>광고비 수정</DialogTitle>
                  <ModalText>
                    {SLOT_LABEL[detailSlot].product} 상품의 새 계약에 적용할 기간별 광고비를 설정해
                    주세요. 기존 계약의 결제 금액은 유지됩니다.
                  </ModalText>
                  {AD_PERIODS.map(({ value, label, days }, index) => {
                    const fieldLabel = `${days > 1 ? `${label}(${days}일)` : label} 광고비`;
                    return (
                      <label
                        key={value}
                        style={{ display: 'grid', gap: 8 }}
                        htmlFor={`${inputId}-${value}`}
                      >
                        <span style={{ ...textStyle.subtitle, color: c.gray900 }}>
                          {fieldLabel}
                        </span>
                        <PriceField>
                          <PriceInput
                            id={`${inputId}-${value}`}
                            inputMode="numeric"
                            autoFocus={index === 0}
                            value={draft[value] ? Number(draft[value]).toLocaleString() : ''}
                            onChange={(event) => {
                              const next = digitsOnly(event.target.value);
                              setDraft((prev) => ({ ...prev, [value]: next }));
                            }}
                            aria-label={fieldLabel}
                          />
                          <Won>원</Won>
                        </PriceField>
                      </label>
                    );
                  })}
                  <DialogActions>
                    <DialogButton type="button" onClick={() => setEditing(false)}>
                      취소
                    </DialogButton>
                    <DialogButton
                      type="button"
                      primary
                      disabled={updatePricingMutation.isPending || !current}
                      onClick={savePrice}
                    >
                      {updatePricingMutation.isPending ? '저장 중…' : '저장'}
                    </DialogButton>
                  </DialogActions>
                </DialogBody>
              ) : (
                <>
                  {detailSlot === 'hero' && <DialogThumb aria-hidden="true" />}
                  <DialogBody>
                    <DialogTitle id={titleId}>
                      {detailSlot === 'hero'
                        ? `빅배너 -${detailAd}번 금액`
                        : `${SLOT_LABEL[detailSlot].short} 금액`}
                    </DialogTitle>
                    <InfoRow>
                      <InfoList>
                        <InfoItem>
                          <InfoLabel>현재 광고사</InfoLabel>
                          <InfoValue>{current?.organization ?? '현재 광고 없음'}</InfoValue>
                        </InfoItem>
                        <InfoItem>
                          <InfoLabel>광고 기간</InfoLabel>
                          <InfoValue>{current?.period ?? '-'}</InfoValue>
                        </InfoItem>
                      </InfoList>
                      {current?.currentAdId && (
                        <ReportLink href={hrefOf(`/analytics?ad=${current.currentAdId}`)}>
                          리포트 보기
                        </ReportLink>
                      )}
                    </InfoRow>
                    <DialogActions>
                      <DialogButton type="button" onClick={() => setDetailAd(null)}>
                        취소
                      </DialogButton>
                      <DialogButton type="button" primary onClick={startEditing}>
                        금액 수정하기
                      </DialogButton>
                    </DialogActions>
                  </DialogBody>
                </>
              )}
            </Dialog>
          </Backdrop>,
          document.body,
        )}
    </Screen>
  );
}
