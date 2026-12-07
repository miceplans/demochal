'use client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import styled from '@emotion/styled';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, generated } from '@semochal/api-client';
import { UserShell, Logo } from '@/components/common/UserShell';
import { Button, Stack } from '@/components/common/Primitives';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { useUserStore } from '@/stores/useUserStore';
import { invalidateAuth, needsTermsAgreement, useAuth } from '@/features/auth/AuthProvider';
import { useLoginRedirect } from '@/components/auth/RequireAuth';
import { celebrateBadgeAcquisition } from '@/lib/confetti';

// Figma 온보딩 페이지(1813:10172): 소개 슬라이드 3장 → 설문 안내 → 활동 선택 → 관심 분야·목적·도전 선택.
// 화면은 모바일 402×874 프레임 기준이며, 데스크톱은 배경을 전체 폭으로 깔고 같은 폭의 열을 가운데 둔다.
// 슬라이드 2·3과 설문 안내 배경은 애니메이션 WebP라 최적화(재인코딩) 없이 원본을 그대로 쓴다.
const ASSET = '/assets/onboarding';

const SLIDES = [
  { title: ['특별한 챌린지를', '찾아보세요'] },
  { title: ['나에게 딱 맞는 팀을', '구해보세요'] },
  { title: ['가장 유력한 챌린지에', '지원하세요'] },
] as const;

// 아이콘 이미지는 원본에 여백이 있어 Figma와 같은 비율로 확대·이동해 45.6px 칸에 맞춘다.
const ACTIVITIES = [
  { label: '초등학생', icon: 'activity-elementary.png', crop: [-20, -20, 140, 140] },
  { label: '중학생', icon: 'activity-middle.png', crop: [-14.45, -14.44, 128.94, 128.96] },
  { label: '고등학생', icon: 'activity-high.png', crop: [-31.32, -46, 179.71, 179.71] },
  { label: '대학생', icon: 'activity-university.png', crop: [-9.17, -9.11, 118.3, 118.3] },
  { label: '대학원생', icon: 'activity-graduate.png', crop: [-30.66, -40.73, 172.73, 172.73] },
  { label: '취준생', icon: 'activity-jobseeker.png', crop: [-49.23, -54.83, 208.41, 208.41] },
  { label: '직장인', icon: 'activity-worker.png', crop: [-38.93, -44.49, 183.33, 183.33] },
] as const;

export const ONBOARDING_INTERESTS = [
  'IT',
  '디자인',
  '영상',
  '문학',
  '창업',
  '과학',
  '광고',
  '음악',
  '취업',
  '사회공헌',
];
export const ONBOARDING_PURPOSES = [
  '포트폴리오를 쌓고 싶어요',
  '상금이 목적이에요',
  '취업·이직·스펙업에 활용하고 싶어요',
  '실력을 검증하고 새로운 걸 배우고 싶어요',
  '사람들과 네트워킹하고 싶어요',
];
export const ONBOARDING_CHALLENGES = ['공모전', '대외활동', '행사', '멘토링', '채용'];

type Section = {
  key: string;
  title: readonly string[];
  options: readonly string[];
  /** 줄마다 놓을 칩 수(Figma 고정 줄 구성). null이면 한 줄에 하나씩 세로로 쌓는다. */
  rows: readonly number[] | null;
};
const SECTIONS: readonly Section[] = [
  {
    key: 'interests',
    title: ['어떤 분야에', '관심이 있으신가요?'],
    options: ONBOARDING_INTERESTS,
    rows: [5, 5],
  },
  { key: 'purpose', title: ['참여 목적은 무엇인가요?'], options: ONBOARDING_PURPOSES, rows: null },
  {
    key: 'challenge',
    title: ['어떤 도전에', '관심이 있으신가요?'],
    options: ONBOARDING_CHALLENGES,
    rows: [3, 2],
  },
];

function chipRows(options: readonly string[], rows: readonly number[] | null): string[][] {
  if (!rows) return options.map((o) => [o]);
  const out: string[][] = [];
  let start = 0;
  for (const n of rows) {
    out.push(options.slice(start, start + n));
    start += n;
  }
  return out;
}

// 설문 안내 화면이 활동 선택으로 넘어가기까지의 시간.
const INTRO_NOTICE_MS = 1800;
// 활동 휠: 항목 높이 45.6 + 간격 70 = 115.6px, 선택 항목 상단은 휠 위에서 98px(Figma 1808:9752).
const WHEEL_ITEM = 45.645;
const WHEEL_PITCH = 115.635;
const WHEEL_HEIGHT = 276.166;
const WHEEL_SELECTED_TOP = 98;

const Screen = styled.div<{ $scroll?: boolean }>(({ $scroll }) => ({
  // 배경은 화면 전체 폭으로 깔고, 콘텐츠만 Figma 모바일 폭(402) 열로 가운데 둔다.
  position: 'relative',
  width: '100%',
  minHeight: $scroll ? 0 : 'calc(100dvh - 56px)',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
  overflow: 'hidden',
  background: c.white,
  [mobile]: { minHeight: '100dvh' },
}));
// 배경 빛은 콘텐츠 열(402) 기준 좌표라, 화면 폭과 관계없이 열과 함께 가운데에 놓는다.
const GlowLayer = styled.span({
  position: 'absolute',
  top: 0,
  bottom: 0,
  left: '50%',
  width: 402,
  transform: 'translateX(-50%)',
  pointerEvents: 'none',
});
const Glow = styled.span<{ $left: number; $bottom: number }>(({ $left, $bottom }) => ({
  position: 'absolute',
  left: $left,
  bottom: $bottom,
  width: 291,
  height: 291,
  pointerEvents: 'none',
  '& img': {
    position: 'absolute',
    // SVG에 블러 여백이 포함돼 있어 원 크기(291) 기준 사방 83.71%만큼 넓다(Figma 동일).
    left: '-83.71%',
    top: '-83.71%',
    width: '267.42%',
    height: '267.42%',
    maxWidth: 'none',
  },
}));
const Content = styled.div<{ $padX: number }>(({ $padX }) => ({
  position: 'relative',
  flex: 1,
  width: '100%',
  maxWidth: 402,
  margin: '0 auto',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
  alignItems: 'stretch',
  padding: `80px ${$padX}px`,
  gap: 56,
}));
const Title = styled.h1({
  margin: 0,
  fontFamily: textStyle.h1.fontFamily,
  fontSize: mobileFontSize(30),
  fontWeight: 600,
  lineHeight: 'normal',
  color: c.gray900,
  '& span': { display: 'block' },
});
// 슬라이드 카드는 제목과 다음 버튼 사이 남는 높이의 세로 가운데에 둔다(화면 높이가 달라도 가운데 유지).
const SlideArea = styled.div({
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
});
const NextButton = styled(Button)({
  // 화면 좌우 여백(20/40)과 무관하게 Figma처럼 356px 폭으로 가운데 둔다.
  width: 'min(356px, calc(100vw - 46px))',
  flexShrink: 0,
  alignSelf: 'center',
  height: 53,
  minHeight: 53,
  border: 0,
  borderRadius: 11.676,
  padding: '0 24px',
  fontSize: mobileFontSize(16),
  fontWeight: 600,
  lineHeight: 1.4,
  '&:disabled': { cursor: 'not-allowed', opacity: 0.4 },
});

// ── 소개 슬라이드 ──────────────────────────────────────────────
const Carousel = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 60,
  // 세로 스크롤은 브라우저에 맡기고 가로 드래그만 슬라이드 이동에 쓴다.
  touchAction: 'pan-y',
  userSelect: 'none',
  outline: 'none',
});
// 뷰포트를 카드 폭과 같게 둬 현재 카드가 항상 화면 정중앙에 온다.
const Viewport = styled.div({
  width: 302.972,
  // 모바일은 Figma처럼 양옆 카드가 화면 끝에 살짝 보이고, 넓은 화면에서는 현재 카드만 가운데 보인다.
  '@media (min-width: 481px)': { overflow: 'hidden', borderRadius: 27.116 },
});
const SLIDE_PITCH = 332.972; // 카드 폭 302.972 + 간격 30
// 이 거리(px) 이상 끌고 놓으면 옆 카드로 넘어간다.
const SWIPE_THRESHOLD = 50;
const Track = styled.div({
  display: 'flex',
  gap: 30,
  cursor: 'grab',
  transition: 'transform .5s ease-in-out',
  '&[data-dragging="true"]': { transition: 'none', cursor: 'grabbing' },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
});
// 3개 점(Figma 1764:11214: 8px 원, 중심 간격 20px). 현재 카드의 점만 브랜드 색으로 채운다.
const Dots = styled.div({ display: 'flex', gap: 12, height: 8 });
const Dot = styled.button({
  width: 8,
  height: 8,
  padding: 0,
  border: 0,
  borderRadius: '50%',
  background: c.gray200,
  cursor: 'pointer',
  transition: 'background .3s ease',
  '&[aria-current="true"]': { background: c.primary },
});
const Card = styled.div<{ $variant: 0 | 1 | 2 }>(({ $variant }) => ({
  position: 'relative',
  flexShrink: 0,
  width: 302.972,
  height: 322,
  borderRadius: 27.116,
  padding: 27.116,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: $variant === 0 ? 'flex-end' : 'center',
  overflow: 'hidden',
  background:
    $variant === 0
      ? `linear-gradient(217.76deg, ${c.primary} 2.9%, ${c.primaryDeep} 97.1%)`
      : $variant === 1
        ? c.primary
        : `linear-gradient(101.76deg, ${c.primary} 32.84%, ${c.lightBlue} 129.7%)`,
}));
const TeamArt = styled.div({
  position: 'relative',
  width: '100%',
  aspectRatio: '163 / 100',
  overflow: 'hidden',
  '& img': {
    position: 'absolute',
    top: 0,
    left: '-26.7%',
    width: '153.37%',
    height: '100%',
    maxWidth: 'none',
  },
});

function IntroSlides({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  // 드래그 중 손가락/마우스를 따라 움직인 거리(px). null이면 드래그 중이 아니다.
  const [dragX, setDragX] = useState<number | null>(null);
  const dragStart = useRef<{ id: number; x: number } | null>(null);
  const last = SLIDES.length - 1;
  const go = (next: number) => {
    if (next < 0) return;
    if (next > last) onDone();
    else setIndex(next);
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragStart.current = { id: e.pointerId, x: e.clientX };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragX(0);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start || start.id !== e.pointerId) return;
    let dx = e.clientX - start.x;
    // 첫/마지막 카드 바깥으로는 덜 끌려가게(고무줄 효과) 한다.
    if ((index === 0 && dx > 0) || (index === last && dx < 0)) dx /= 3;
    setDragX(dx);
  };
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    dragStart.current = null;
    setDragX(null);
    if (dx <= -SWIPE_THRESHOLD && index < last) setIndex(index + 1);
    else if (dx >= SWIPE_THRESHOLD && index > 0) setIndex(index - 1);
  };
  const cancelDrag = () => {
    dragStart.current = null;
    setDragX(null);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' && index < last) setIndex(index + 1);
    else if (e.key === 'ArrowLeft' && index > 0) setIndex(index - 1);
  };
  const slide = SLIDES[index] ?? SLIDES[0];
  return (
    <Screen>
      <GlowLayer aria-hidden>
        <Glow $left={199} $bottom={-107}>
          <Image src={`${ASSET}/glow.svg`} alt="" width={778} height={778} unoptimized />
        </Glow>
        <Glow $left={-81} $bottom={-81}>
          <Image src={`${ASSET}/glow.svg`} alt="" width={778} height={778} unoptimized />
        </Glow>
      </GlowLayer>
      <Content $padX={20}>
        <Title aria-live="polite">
          {slide.title.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </Title>
        <SlideArea>
          <Carousel
            role="region"
            aria-roledescription="carousel"
            aria-label="세모챌 소개"
            tabIndex={0}
            onKeyDown={onKeyDown}
          >
            <Viewport
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={cancelDrag}
            >
              <Track
                data-dragging={dragX !== null}
                style={{ transform: `translateX(${-SLIDE_PITCH * index + (dragX ?? 0)}px)` }}
              >
                <Card $variant={0} aria-hidden={index !== 0}>
                  <Image
                    src={`${ASSET}/slide-challenge.svg`}
                    alt=""
                    draggable={false}
                    width={249}
                    height={166}
                    unoptimized
                  />
                </Card>
                <Card $variant={1} aria-hidden={index !== 1}>
                  <TeamArt>
                    <Image
                      src={`${ASSET}/people-asterisk.webp`}
                      alt=""
                      draggable={false}
                      width={640}
                      height={256}
                      unoptimized
                    />
                  </TeamArt>
                </Card>
                <Card $variant={2} aria-hidden={index !== 2}>
                  <Image
                    src={`${ASSET}/paper-writing.webp`}
                    alt=""
                    draggable={false}
                    width={268}
                    height={268}
                    unoptimized
                    style={{ objectFit: 'cover' }}
                  />
                </Card>
              </Track>
            </Viewport>
            <Dots>
              {SLIDES.map((_, i) => (
                <Dot
                  key={i}
                  type="button"
                  aria-label={`${i + 1}번째 소개`}
                  aria-current={i === index}
                  onClick={() => setIndex(i)}
                />
              ))}
            </Dots>
          </Carousel>
        </SlideArea>
        <NextButton type="button" onClick={() => go(index + 1)}>
          다음
        </NextButton>
      </Content>
    </Screen>
  );
}

// ── 설문 안내 ─────────────────────────────────────────────────
const NoticeBackground = styled.span({
  position: 'absolute',
  left: '50%',
  top: 'calc(50% - 44.67px)',
  width: 402,
  height: 714.667,
  transform: 'translate(-50%, -50%)',
  pointerEvents: 'none',
  '& img': { width: '100%', height: '100%', objectFit: 'cover' },
});
const NoticeGlow = styled.span({
  position: 'absolute',
  left: 'calc(50% - 158px)',
  top: 'calc(50% - 151px)',
  width: 291,
  height: 212,
  pointerEvents: 'none',
  '& img': {
    position: 'absolute',
    left: '-83.71%',
    top: '-114.9%',
    width: '267.42%',
    height: '329.8%',
    maxWidth: 'none',
  },
});
// Figma 1762:10072: 266px 폭 블록이 가로 가운데, 상단이 화면 중앙보다 79px 위(874 기준 358).
const NoticeText = styled.p({
  position: 'absolute',
  left: '50%',
  top: 'calc(50% - 79px)',
  transform: 'translateX(-50%)',
  margin: 0,
  whiteSpace: 'nowrap',
  ...textStyle.mHeroHeading,
  color: c.gray900,
  '& span': { display: 'block' },
});

function SurveyNotice({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, INTRO_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  return (
    <Screen>
      <NoticeGlow aria-hidden>
        <Image src={`${ASSET}/intro-glow.svg`} alt="" width={778} height={699} unoptimized />
      </NoticeGlow>
      <NoticeBackground aria-hidden>
        <Image
          src={`${ASSET}/survey-shapes.webp`}
          alt=""
          width={360}
          height={640}
          unoptimized
          loading="eager"
        />
      </NoticeBackground>
      <NoticeText role="status">
        <span>간단한 설문으로 더더욱 쉽게</span>
        <span>챌린지를 찾을 수 있어요!</span>
      </NoticeText>
    </Screen>
  );
}

// ── 활동 선택 휠 ───────────────────────────────────────────────
const Wheel = styled.div({
  position: 'relative',
  alignSelf: 'center',
  width: 266,
  height: WHEEL_HEIGHT,
});
const WheelList = styled.div({
  height: '100%',
  overflowY: 'auto',
  scrollSnapType: 'y mandatory',
  scrollbarWidth: 'none',
  paddingTop: WHEEL_SELECTED_TOP,
  paddingBottom: WHEEL_HEIGHT - WHEEL_SELECTED_TOP - WHEEL_ITEM,
  scrollPaddingTop: WHEEL_SELECTED_TOP,
  outline: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
  '&:focus-visible': { boxShadow: `inset 0 0 0 2px ${c.lightBlue}`, borderRadius: 12 },
});
const WheelItem = styled.div({
  display: 'flex',
  alignItems: 'center',
  gap: 33.473,
  height: WHEEL_ITEM,
  marginLeft: 35,
  marginBottom: WHEEL_PITCH - WHEEL_ITEM,
  scrollSnapAlign: 'start',
  cursor: 'pointer',
  fontFamily: textStyle.h1.fontFamily,
  fontSize: mobileFontSize(36.516),
  fontWeight: 600,
  lineHeight: 'normal',
  color: c.gray900,
  whiteSpace: 'nowrap',
  '&:last-of-type': { marginBottom: 0 },
});
const WheelIcon = styled.span({
  position: 'relative',
  flexShrink: 0,
  width: WHEEL_ITEM,
  height: WHEEL_ITEM,
  overflow: 'hidden',
  '& img': { position: 'absolute', maxWidth: 'none' },
});
const WheelFade = styled.span({
  position: 'absolute',
  left: 9,
  top: -5.417,
  width: 247.304,
  height: 288,
  pointerEvents: 'none',
  background: `linear-gradient(to bottom, ${c.white} 0%, transparent 47.115%, ${c.white} 88.462%)`,
});

function ActivityWheel({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const listRef = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(
    0,
    ACTIVITIES.findIndex((a) => a.label === value),
  );
  const scrollTo = (index: number, behavior: ScrollBehavior = 'smooth') => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    listRef.current?.scrollTo?.({
      top: index * WHEEL_PITCH,
      behavior: reduced ? 'auto' : behavior,
    });
  };
  const select = (index: number) => {
    const next = ACTIVITIES[Math.min(ACTIVITIES.length - 1, Math.max(0, index))];
    if (next && next.label !== value) onChange(next.label);
  };
  // 처음 그릴 때 저장된 선택 항목이 가운데 오도록 맞춘다(뒤로 가기로 돌아온 경우 포함).
  useEffect(() => {
    scrollTo(selectedIndex, 'auto');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    select(Math.round(el.scrollTop / WHEEL_PITCH));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const delta = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = Math.min(ACTIVITIES.length - 1, Math.max(0, selectedIndex + delta));
    select(next);
    scrollTo(next);
  };
  return (
    <Wheel>
      <WheelList
        ref={listRef}
        role="listbox"
        aria-label="현재 활동"
        aria-activedescendant={`onboarding-activity-${selectedIndex}`}
        tabIndex={0}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
      >
        {ACTIVITIES.map((activity, i) => {
          const [left, top, width, height] = activity.crop;
          return (
            <WheelItem
              key={activity.label}
              id={`onboarding-activity-${i}`}
              role="option"
              aria-selected={i === selectedIndex}
              onClick={() => {
                select(i);
                scrollTo(i);
              }}
            >
              <WheelIcon aria-hidden>
                <Image
                  src={`${ASSET}/${activity.icon}`}
                  alt=""
                  width={96}
                  height={96}
                  sizes="96px"
                  style={{
                    left: `${left}%`,
                    top: `${top}%`,
                    width: `${width}%`,
                    height: `${height}%`,
                  }}
                />
              </WheelIcon>
              {activity.label}
            </WheelItem>
          );
        })}
      </WheelList>
      <WheelFade aria-hidden />
    </Wheel>
  );
}

// ── 관심 분야·목적·도전 선택 ───────────────────────────────────
const Sections = styled.div({ display: 'flex', flexDirection: 'column', gap: 56 });
// 지금 답하는 섹션만 또렷하게, 나머지는 흐리게 둔다(흐린 섹션도 누르거나 스크롤해 오면 다시 고칠 수 있다).
const Section = styled.section({
  display: 'flex',
  flexDirection: 'column',
  gap: 48,
  opacity: 0.3,
  transition: 'opacity .3s ease',
  '&[data-active="true"]': { opacity: 1 },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
});
const Chips = styled.div<{ $column?: boolean }>(({ $column }) => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: $column ? 4.4 : 8,
}));
// Figma는 줄 구성을 고정해 둔다(둘째 줄이 콘텐츠 폭을 몇 px 넘는 것도 원본과 같다).
// 좁은 기기(<380px)에서만 줄바꿈을 허용해 칩이 화면 밖으로 잘리지 않게 한다.
const ChipRow = styled.div({
  display: 'flex',
  flexWrap: 'nowrap',
  gap: 5,
  '@media (max-width: 379px)': { flexWrap: 'wrap', rowGap: 8 },
});
const SurveyChip = styled.button({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: 34.5,
  maxWidth: '100%',
  padding: '0 13.7px',
  border: 0,
  borderRadius: 999,
  background: c.gray100,
  color: c.gray700,
  fontFamily: textStyle.h1.fontFamily,
  // 줄 구성이 Figma와 같도록 칩 글자는 모바일 +1px 보정 없이 원본 크기를 쓴다.
  fontSize: '16.418px',
  flexShrink: 0,
  fontWeight: 400,
  lineHeight: 'normal',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  cursor: 'pointer',
  transition: 'background 0.15s ease, color 0.15s ease, transform 0.1s ease',
  '&[aria-pressed="true"]': { background: c.primary, color: c.gray100, fontWeight: 600 },
  '&:active': { transform: 'scale(0.95)' },
});

// 한 섹션에 답하고 이 시간(ms) 동안 더 고르지 않으면 다음 섹션으로 넘어간다(복수 선택 여유).
const SECTION_ADVANCE_MS = 700;

function InterestsSurvey({
  pending,
  onSubmit,
}: {
  pending: boolean;
  onSubmit: (data: { interests: string[]; purposes: string[]; challengeTypes: string[] }) => void;
}) {
  const survey = useUserStore((s) => s.survey);
  const setSurvey = useUserStore((s) => s.setSurvey);
  const [active, setActive] = useState(0);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const advanceTimer = useRef<number | undefined>(undefined);
  // 자동 스크롤 중에는 스크롤 위치로 현재 섹션을 다시 계산하지 않는다.
  const autoScrolling = useRef(false);
  const autoScrollTimer = useRef<number | undefined>(undefined);

  const autoScroll = (scroll: (behavior: ScrollBehavior) => void) => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    autoScrolling.current = true;
    window.clearTimeout(autoScrollTimer.current);
    autoScrollTimer.current = window.setTimeout(() => {
      autoScrolling.current = false;
    }, 900);
    scroll(reduced ? 'auto' : 'smooth');
  };

  // 사용자가 직접 스크롤하면 화면 가운데에 가장 가까운 섹션을 현재 섹션으로 삼는다.
  useEffect(() => {
    const onScroll = () => {
      if (autoScrolling.current) return;
      // 화면에 섹션 셋이 거의 다 들어가 스크롤 여유가 짧으므로, 맨 위/맨 아래는 첫/마지막 섹션으로 본다.
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (window.scrollY <= 4) return setActive(0);
      if (maxScroll > 0 && window.scrollY >= maxScroll - 4) return setActive(SECTIONS.length - 1);
      const mid = window.innerHeight / 2;
      let best = -1;
      let bestDist = Infinity;
      sectionRefs.current.forEach((el, i) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dist = Math.abs(r.top + r.height / 2 - mid);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      });
      if (best >= 0) setActive(best);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(advanceTimer.current);
      window.clearTimeout(autoScrollTimer.current);
    };
  }, []);

  // 이전 버전 선택지(예: 'IT/SW')가 로컬에 남아 있어도 현재 화면의 선택지만 보여주고 저장한다.
  const picked = (key: string, options: readonly string[]) =>
    (survey[key] ?? EMPTY).filter((x) => options.includes(x));
  const selections = SECTIONS.map((s) => picked(s.key, s.options));
  const complete = selections.every((x) => x.length > 0);
  const toggle = (index: number, value: string) => {
    const section = SECTIONS[index];
    if (!section) return;
    const current = picked(section.key, section.options);
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    setSurvey(section.key, next);
    setActive(index);
    window.clearTimeout(advanceTimer.current);
    if (next.length === 0) return;
    advanceTimer.current = window.setTimeout(() => {
      if (index < SECTIONS.length - 1) {
        setActive(index + 1);
        const el = sectionRefs.current[index + 1];
        autoScroll((behavior) => el?.scrollIntoView?.({ behavior, block: 'center' }));
      } else {
        // 마지막 섹션까지 답하면 아래의 다음 버튼이 보이도록 끝까지 내린다.
        autoScroll((behavior) =>
          window.scrollTo?.({ top: document.documentElement.scrollHeight, behavior }),
        );
      }
    }, SECTION_ADVANCE_MS);
  };
  return (
    <UserShell compact navigation={false} footer={false} hideMobileHeader>
      <Screen $scroll>
        <Content $padX={40}>
          <Sections>
            {SECTIONS.map((section, i) => (
              <Section
                key={section.key}
                ref={(el) => {
                  sectionRefs.current[i] = el;
                }}
                data-active={i === active}
                aria-labelledby={`onboarding-${section.key}`}
              >
                <Title id={`onboarding-${section.key}`} as={i === 0 ? 'h1' : 'h2'}>
                  {section.title.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </Title>
                <Chips $column={!section.rows}>
                  {chipRows(section.options, section.rows).map((row) => (
                    <ChipRow key={row.join()}>
                      {row.map((option) => (
                        <SurveyChip
                          key={option}
                          type="button"
                          aria-pressed={selections[i]?.includes(option) ?? false}
                          onClick={() => toggle(i, option)}
                        >
                          {option}
                        </SurveyChip>
                      ))}
                    </ChipRow>
                  ))}
                </Chips>
              </Section>
            ))}
          </Sections>
          <NextButton
            type="button"
            disabled={!complete || pending}
            onClick={() =>
              onSubmit({
                interests: selections[0] ?? [],
                purposes: selections[1] ?? [],
                challengeTypes: selections[2] ?? [],
              })
            }
          >
            다음
          </NextButton>
        </Content>
      </Screen>
    </UserShell>
  );
}

const steps = ['activity', 'interests'] as const;
const EMPTY: readonly string[] = [];

export function OnboardingPage({ step }: { step: string }) {
  const router = useRouter();
  const survey = useUserStore((s) => s.survey);
  const setSurvey = useUserStore((s) => s.setSurvey);
  const queryClient = useQueryClient();
  // 설문은 첫 가입/로그인 사용자만 진행한다. 서버의 onboardingSurvey(null = 미완료)가 유일한 기준이다.
  // 다른 탭에서 계정이 바뀌었을 수 있으므로 캐시된 /auth/me를 믿지 않고 진입할 때 새로 조회한 결과로만 판단한다.
  const auth = useAuth();
  // 설문 경로는 로그인 후 돌아올 곳(next)으로 쓰지 않는다(sanitizeNextPath가 막는 경로).
  const redirectToLogin = useLoginRedirect({ withNext: false });
  const { refetch: refetchAuth } = auth;
  const [refetchedOnMount, setRefetchedOnMount] = useState(false);
  useEffect(() => {
    let active = true;
    void refetchAuth().finally(() => {
      if (active) setRefetchedOnMount(true);
    });
    return () => {
      active = false;
    };
  }, [refetchAuth]);
  const authChecked = refetchedOnMount && !auth.isFetching;
  const unauthenticated = auth.status === 'unauthenticated';
  const alreadySurveyed =
    authChecked && auth.user !== undefined && auth.user.onboardingSurvey !== null;
  // 필수 약관 동의가 설문보다 먼저다.
  const needsAgreement = authChecked && needsTermsAgreement(auth.user);
  // 실패하면 전역 MutationCache가 에러 토스트를 띄우고, 로컬 완료 처리하지 않아 다시 시도할 수 있다.
  const saveSurvey = generated.useSaveOnboardingSurvey({
    mutation: {
      meta: { handledErrorStatuses: [409] },
      onSuccess: () => {
        void invalidateAuth(queryClient);
        celebrateBadgeAcquisition();
        router.replace('/');
      },
      onError: (error) => {
        // 409: 다른 탭/기기에서 이미 설문을 완료했다.
        if (error instanceof ApiError && error.status === 409) {
          void invalidateAuth(queryClient);
          router.replace('/');
        }
      },
    },
  });

  useEffect(() => {
    if (!authChecked) return;
    if (unauthenticated) redirectToLogin('guard');
    else if (needsAgreement) router.replace('/onboarding/agreements');
    else if (alreadySurveyed) router.replace('/');
  }, [authChecked, unauthenticated, needsAgreement, alreadySurveyed, router, redirectToLogin]);

  // 이미 활동을 고른 적이 있으면(관심 분야 화면에서 뒤로 온 경우) 소개를 다시 보여주지 않는다.
  const [phase, setPhase] = useState<'slides' | 'notice' | 'activity'>(() =>
    survey.activity?.length ? 'activity' : 'slides',
  );
  const activity = survey.activity?.[0] ?? '';
  const ready = !(!authChecked || unauthenticated || needsAgreement || alreadySurveyed);
  // 휠은 항상 한 항목이 가운데 놓이므로 선택 전에도 첫 항목을 선택값으로 둔다.
  useEffect(() => {
    if (ready && step === 'activity' && phase === 'activity' && !activity) {
      setSurvey('activity', [ACTIVITIES[0].label]);
    }
  }, [ready, step, phase, activity, setSurvey]);

  if (!ready) return null;
  if (auth.status === 'error') {
    // 네트워크/서버 오류는 로그인 만료가 아니므로 설문 화면에 머물며 다시 확인할 수 있게 한다.
    // (오류 토스트는 전역 QueryCache가 띄운다.)
    return (
      <UserShell compact navigation={false} footer={false} hideMobileHeader>
        <Screen>
          <Content $padX={20}>
            <Stack gap={16} style={{ alignItems: 'flex-start' }}>
              <Logo dot />
              <p style={{ ...textStyle.body, color: c.gray700 }}>
                로그인 정보를 확인하지 못했어요. 잠시 후 다시 시도해주세요.
              </p>
              <Button onClick={() => void auth.refetch()}>다시 시도</Button>
            </Stack>
          </Content>
        </Screen>
      </UserShell>
    );
  }

  if (step === steps[0]) {
    return (
      <UserShell compact navigation={false} footer={false} hideMobileHeader>
        {phase === 'slides' ? (
          <IntroSlides onDone={() => setPhase('notice')} />
        ) : phase === 'notice' ? (
          <SurveyNotice onDone={() => setPhase('activity')} />
        ) : (
          <Screen>
            <Content $padX={40}>
              <Title>
                <span>지금 어떤 활동을 하고</span>
                <span>계신가요?</span>
              </Title>
              <ActivityWheel value={activity} onChange={(x) => setSurvey('activity', [x])} />
              <NextButton
                type="button"
                disabled={!activity}
                onClick={() => router.push(`/onboarding/${steps[1]}`)}
              >
                다음
              </NextButton>
            </Content>
          </Screen>
        )}
      </UserShell>
    );
  }

  return (
    <InterestsSurvey
      pending={saveSurvey.isPending}
      onSubmit={(data) => saveSurvey.mutate({ data })}
    />
  );
}
