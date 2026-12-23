'use client';

import { useEffect, useRef, type MouseEvent } from 'react';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { ResponsiveContestCard } from '@/components/contests/ResponsiveContestCard';
import type { Contest } from '@/data/user-design';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { sendAdBeacon } from './ad-beacon';

/**
 * 공모전 카드 광고(홈 AI 추천 맨 앞, 전체 챌린지 첫 줄). 일반 카드와 같은 모양에 '광고' 표시를 달고 노출·클릭을 기록한다.
 * 노출은 카드가 절반 이상 보일 때 한 번, 클릭은 카드의 상세 링크를 누를 때만 센다(북마크 버튼 제외).
 */
export function SponsoredContestCard({
  adId,
  contest,
  desktop,
  desktopOnly,
}: {
  adId: string;
  contest: Contest;
  desktop?: 'card' | 'row';
  desktopOnly?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        sendAdBeacon(generated.recordAdImpression, adId);
      },
      { threshold: 0.5 },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [adId]);

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest('a')) sendAdBeacon(generated.recordAdClick, adId);
  };

  return (
    <Sponsored ref={rootRef} desktopOnly={desktopOnly} onClickCapture={handleClick}>
      <ResponsiveContestCard contest={contest} desktop={desktop} desktopOnly={desktopOnly} />
      <AdLabel>광고</AdLabel>
    </Sponsored>
  );
}

const Sponsored = styled('div', { shouldForwardProp: (prop) => prop !== 'desktopOnly' })<{
  desktopOnly?: boolean;
}>(({ desktopOnly }) => ({
  position: 'relative',
  minWidth: 0,
  // 안쪽 DesktopOnly/MobileOnly 래퍼가 그리드 칸 높이를 그대로 채워 옆 카드와 높이가 같게 한다.
  '& > div': { height: '100%' },
  ...(desktopOnly ? { [mobile]: { display: 'none' } } : {}),
}));
const AdLabel = styled.span({
  position: 'absolute',
  zIndex: 1,
  top: 10,
  right: 10,
  padding: '4px 8px',
  borderRadius: 4,
  background: c.overlayDark,
  color: c.white,
  pointerEvents: 'none',
  ...textStyle.mBadgeText,
});
