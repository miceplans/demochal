'use client';
import { DesktopOnly, MobileOnly } from '@/components/common/Primitives';
import { type Contest } from '@/data/user-design';
import { ContestCard } from './ContestCard';
import { contestHref } from './contest-links';

// 데스크톱/모바일 카드 형태를 CSS 미디어쿼리로 나눈다(SSR 불일치 없이 기존 DesktopOnly/MobileOnly 패턴 유지).
export function ResponsiveContestCard({
  contest,
  desktop = 'card',
  mobileVariant = 'simple',
  desktopOnly = false,
}: {
  contest: Contest;
  /** card: Figma contestCard/normal 포스터 카드, row: Figma Variant4 가로형 카드. */
  desktop?: 'card' | 'row';
  /** horizontal: 모바일 가로형 카드. */
  mobileVariant?: 'simple' | 'horizontal';
  /** 데스크톱 2줄째 카드처럼 모바일에서는 그리지 않는 카드. */
  desktopOnly?: boolean;
}) {
  const href = contestHref(contest.id, contest.publicNo);
  return (
    <>
      <DesktopOnly>
        <ContestCard
          contest={contest}
          href={href}
          variant={desktop === 'row' ? 'list' : 'poster'}
        />
      </DesktopOnly>
      {!desktopOnly && (
        <MobileOnly>
          {mobileVariant === 'horizontal' ? (
            <ContestCard contest={contest} href={href} horizontal />
          ) : (
            <ContestCard contest={contest} href={href} simple />
          )}
        </MobileOnly>
      )}
    </>
  );
}
