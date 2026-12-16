import styled from '@emotion/styled';
import { Shimmer } from '@/components/common/Skeleton';
import { mobile, colors as c } from '@/styles/design';

/** 포스터형 공모전 카드(ResponsiveContestCard) 자리에 깔리는 로딩 스켈레톤. */
export function ContestPosterSkeleton({ hideOnMobile = false }: { hideOnMobile?: boolean }) {
  return (
    <PosterSkeletonCard data-skeleton-card $hideOnMobile={hideOnMobile}>
      <Shimmer className="artwork" />
      <div className="body">
        <Shimmer className="title" />
        <Shimmer className="meta" />
      </div>
    </PosterSkeletonCard>
  );
}

// 홈 포스터 카드(ContestCard poster 298:416) 스켈레톤. 모바일에서는 simple 카드처럼 정사각형 이미지+본문.
const PosterSkeletonCard = styled.div<{ $hideOnMobile?: boolean }>(({ $hideOnMobile }) => ({
  aspectRatio: '298 / 416',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 12,
  background: c.white,
  overflow: 'hidden',
  '.artwork': { flex: 1, minHeight: 0, borderRadius: 0 },
  '.body': { display: 'flex', flexDirection: 'column', gap: 8, padding: 14 },
  '.title': { width: '76%', height: 16 },
  '.meta': { width: '48%' },
  [mobile]: {
    aspectRatio: 'auto',
    border: `0.5px solid ${c.gray200}`,
    '.artwork': { flex: 'none', aspectRatio: '416 / 415' },
  },
  ...($hideOnMobile ? { [mobile]: { display: 'none' } } : {}),
}));
