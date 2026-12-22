'use client';
import Link from 'next/link';
import styled from '@emotion/styled';
import { DesktopOnly, MobileOnly, SectionHeader } from '@/components/common/Primitives';
import { SkeletonStatus } from '@/components/common/Skeleton';
import { ScrollRail } from '@/components/ui/ScrollRail';
import { type Contest } from '@/data/user-design';
import { useViewState } from '@/lib/navigation-history';
import { mobile, colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { ContestPosterSkeleton } from './ContestPosterSkeleton';
import { ResponsiveContestCard } from './ResponsiveContestCard';

// 데스크톱에서 한 번에 5개씩 노출한다.
const PAGE_SIZE = 5;

/**
 * 공모전 카드 섹션: 데스크톱은 5개씩 페이지로 넘기고 모바일은 가로 레일로 보여준다.
 * 홈 '가장 인기많은 공모전'과 팀원 찾기 '합격확률이 높아요!'가 함께 쓴다. 결과가 없으면 섹션을 숨긴다.
 */
export function PagedContestSection({
  title,
  titleId,
  label,
  contests,
  pending,
  moreHref,
}: {
  title: string;
  titleId: string;
  /** 페이지 버튼·로딩 안내에 쓰는 목록 이름(예: '인기 공모전'). */
  label: string;
  contests: Contest[];
  pending: boolean;
  /** 제목 오른쪽 '더보기 →' 링크(없으면 그리지 않는다). */
  moreHref?: string;
}) {
  const [page, setPage] = useViewState(`${titleId}.page`, 0);
  const pageCount = Math.ceil(contests.length / PAGE_SIZE);
  const safePage = Math.min(page, Math.max(0, pageCount - 1));

  if (contests.length === 0) {
    if (!pending) return null;
    const skeletons = Array.from({ length: PAGE_SIZE }, (_, index) => (
      <ContestPosterSkeleton key={index} />
    ));
    return (
      <section>
        <SectionHeader title={title} />
        <div style={{ height: 16 }} />
        <SkeletonStatus role="status" aria-label={`${label}을 불러오는 중입니다`}>
          <DesktopOnly>
            <Grid aria-hidden="true">{skeletons}</Grid>
          </DesktopOnly>
          <MobileOnly>
            <Rail aria-hidden="true">{skeletons}</Rail>
          </MobileOnly>
        </SkeletonStatus>
      </section>
    );
  }

  const pager = pageCount > 1 && (
    <DesktopOnly>
      <Pager>
        <button
          type="button"
          aria-label={`이전 ${label}`}
          disabled={safePage === 0}
          onClick={() => setPage(safePage - 1)}
        >
          ‹
        </button>
        <span aria-live="polite">
          {safePage + 1} / {pageCount}
        </span>
        <button
          type="button"
          aria-label={`다음 ${label}`}
          disabled={safePage >= pageCount - 1}
          onClick={() => setPage(safePage + 1)}
        >
          ›
        </button>
      </Pager>
    </DesktopOnly>
  );

  return (
    <section aria-labelledby={titleId}>
      <SectionHeader
        title={<span id={titleId}>{title}</span>}
        action={
          moreHref ? (
            <Actions>
              {pager}
              <More href={moreHref}>더보기 →</More>
            </Actions>
          ) : (
            pager
          )
        }
      />
      <div style={{ height: 16 }} />
      <DesktopOnly>
        <Grid>
          {contests.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE).map((contest) => (
            <ResponsiveContestCard key={contest.id} contest={contest} />
          ))}
        </Grid>
      </DesktopOnly>
      <MobileOnly>
        <ScrollRail as={Rail}>
          {contests.map((contest) => (
            <ResponsiveContestCard key={contest.id} contest={contest} />
          ))}
        </ScrollRail>
      </MobileOnly>
    </section>
  );
}

const Actions = styled.div({ display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0 });
const More = styled(Link)({
  ...textStyle.secondaryText,
  color: c.gray500,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
});
// 데스크톱은 1200px 컨테이너에 5열(간격 16px)로 5개씩 보여준다.
const Grid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
  gap: 16,
});
const Pager = styled.div({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  ...textStyle.metaText,
  color: c.gray700,
  button: {
    display: 'grid',
    placeItems: 'center',
    width: 28,
    height: 28,
    padding: 0,
    borderRadius: '50%',
    border: `0.5px solid ${c.gray200}`,
    background: c.white,
    color: c.gray900,
    fontSize: mobileFontSize(16),
    lineHeight: 1,
    cursor: 'pointer',
  },
  'button:disabled': { color: c.gray300, cursor: 'default' },
});
// 모바일 가로 레일.
const Rail = styled.div({
  display: 'flex',
  gap: 16,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '& > *': { flex: '0 0 298px', minWidth: 0 },
  [mobile]: { gap: 8, '& > *': { flex: '0 0 160px' } },
});
