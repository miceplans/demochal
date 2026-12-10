'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { SectionHeading } from '@/components/common/Primitives';
import { ScrollRail } from '@/components/ui/ScrollRail';
import { type Contest } from '@/data/user-design';
import { mobile, colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { contestHref } from './contest-links';
import { ResponsiveContestCard } from './ResponsiveContestCard';

// 대표 카드가 다음 공모전으로 바뀌는 간격(ms).
const ROTATE_MS = 4000;

/**
 * 홈 '가장 인기많은 공모전'(Figma 1667:14320) 레이아웃: 왼쪽에 제목 + 돌아가며 바뀌는 대표 카드,
 * 오른쪽에 나머지 공모전 가로 레일. 마우스를 올리거나 포커스가 들어오면 회전을 멈춘다.
 */
export function FeaturedContestShowcase({
  title,
  titleId,
  contests,
  moreHref,
  className,
}: {
  title: string;
  titleId: string;
  contests: Contest[];
  /** 제목 옆 '더보기 →' 링크(없으면 그리지 않는다). */
  moreHref?: string;
  className?: string;
}) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = contests.length;
  useEffect(() => {
    if (total < 2 || paused) return;
    const id = window.setInterval(() => setActive((index) => (index + 1) % total), ROTATE_MS);
    return () => window.clearInterval(id);
  }, [total, paused]);
  // 대표 카드는 하나씩 돌아가며 크게 보여주고, 나머지는 그 다음 순서부터 레일에 놓는다.
  const start = total > 0 ? active % total : 0;
  const [featured, ...rail] = [...contests.slice(start), ...contests.slice(0, start)];
  if (!featured) return null;
  return (
    <Showcase
      className={className}
      aria-labelledby={titleId}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Featured>
        <HeadingRow>
          <SubHeading id={titleId}>{title}</SubHeading>
          {moreHref && <More href={moreHref}>더보기 →</More>}
        </HeadingRow>
        <FeaturedPoster
          key={featured.id}
          href={contestHref(featured.id, featured.publicNo)}
          aria-label={`${featured.title} 상세`}
        >
          {(featured.thumbnailUrl ?? featured.posterUrl) ? (
            // eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다.
            <img
              src={featured.thumbnailUrl ?? featured.posterUrl ?? ''}
              alt={`${featured.title} 포스터`}
            />
          ) : null}
          <FeaturedTitle>{featured.title}</FeaturedTitle>
        </FeaturedPoster>
      </Featured>
      {rail.length > 0 && (
        <RailSlot>
          <ScrollRail as={SmallCardRail}>
            {rail.map((contest) => (
              <ResponsiveContestCard key={contest.id} contest={contest} />
            ))}
          </ScrollRail>
        </RailSlot>
      )}
    </Showcase>
  );
}

const Showcase = styled.section({
  display: 'flex',
  alignItems: 'center',
  gap: 120,
  overflow: 'hidden',
  [mobile]: { flexDirection: 'column', alignItems: 'stretch', gap: 16 },
});
const Featured = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  // 대표 카드는 기본 포스터(298×366)의 1.5배(447×549).
  flex: '0 0 447px',
  minWidth: 0,
  [mobile]: { flex: 'none' },
});
const HeadingRow = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
});
// 대표 카드가 다음 공모전으로 바뀔 때 작은 크기에서 커지며 나타난다.
const featuredGrow = keyframes({
  from: { opacity: 0, transform: 'scale(0.85)' },
  to: { opacity: 1, transform: 'scale(1)' },
});
// Figma 1667:14320: 대표 카드는 포스터(298:366 비율) 아래쪽을 흰색 그라데이션으로 덮고 왼쪽 아래에 공모전 이름을 얹는다.
const FeaturedPoster = styled(Link)({
  position: 'relative',
  display: 'block',
  width: '100%',
  aspectRatio: '298 / 366',
  borderRadius: 12,
  background: c.gray100,
  overflow: 'hidden',
  transition: 'box-shadow 0.2s ease, transform 0.2s ease',
  animation: `${featuredGrow} 0.5s ease`,
  '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 10px 24px rgb(0 0 0 / 8%)' },
  '@media (prefers-reduced-motion: reduce)': {
    transition: 'none',
    transform: 'none',
    animation: 'none',
  },
  img: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  // Figma Rectangle 289: 53% 지점 흰색 0 → 83% 지점 70%, 그 아래는 70% 유지.
  '&::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
    background: `linear-gradient(to bottom, ${c.white}00 53.37%, ${c.white}b3 83.17%)`,
    pointerEvents: 'none',
  },
});
// Figma sec1title: 18 Bold, 카드 왼쪽 15·아래 22 위치. 길면 한 줄 말줄임.
const FeaturedTitle = styled.span({
  ...textStyle.h2_2,
  position: 'absolute',
  left: 15,
  right: 15,
  bottom: 22,
  zIndex: 1,
  color: c.gray900,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
// 마감임박 등 다른 섹션 제목과 같은 SectionHeading(18 Bold)을 쓴다.
const SubHeading = styled(SectionHeading)({ margin: 0 });
const More = styled(Link)({
  ...textStyle.secondaryText,
  color: c.gray500,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
  flexShrink: 0,
});
// ScrollRail 래퍼가 flex 아이템이 되므로 남는 폭을 채우도록 감싼다.
const RailSlot = styled.div({ flex: 1, minWidth: 0, width: '100%' });
// Figma Frame 538(홈 부트캠프 레일도 공유): 298 카드를 229로 축소한 인스턴스(글자·여백까지 0.768배) 가로 레일(간격 12).
// 카드 자체를 298로 그린 뒤 zoom으로 줄여 Figma 축소 인스턴스와 같은 비율을 낸다.
const SMALL_CARD_ZOOM = 229 / 298;
export const SmallCardRail = styled.div({
  display: 'flex',
  gap: 12,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '& > div': { flex: '0 0 298px', minWidth: 0, zoom: SMALL_CARD_ZOOM },
  [mobile]: { '& > div': { flex: '0 0 160px', zoom: 1 } },
});
