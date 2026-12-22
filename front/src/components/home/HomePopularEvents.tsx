'use client';
import { type ReactNode } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { keepPreviousData } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import { Chip, DesktopOnly, MobileOnly, SectionHeader } from '@/components/common/Primitives';
import { SkeletonStatus } from '@/components/common/Skeleton';
import { ResponsiveContestCard } from '@/components/contests/ResponsiveContestCard';
import { challengeToContest } from '@/components/contests/challenge-to-contest';
import { ScrollRail } from '@/components/ui/ScrollRail';
import {
  CHALLENGE_THEMES,
  themeHref,
  type ChallengeThemeSlug,
} from '@/components/categories/challenge-themes';
import { useViewState } from '@/lib/navigation-history';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { popularEventsParams, POPULAR_EVENTS_PER_THEME } from './home-queries';

/**
 * 지금 가장 인기있는 이벤트: 홈 카테고리 12개를 탭으로 두고, 고른 카테고리의 진행 중 공모전을
 * 인기순(조회수+북마크) 5개씩 보여준다. 탭을 바꿀 때만 해당 카테고리를 조회한다(첫 탭은 서버 선조회).
 */
export function HomePopularEvents({
  now,
  renderSkeleton,
}: {
  now: number;
  renderSkeleton: (count: number) => ReactNode;
}) {
  const [selected, setSelected] = useViewState<ChallengeThemeSlug>(
    'home.popular',
    CHALLENGE_THEMES[0]!.slug,
  );
  const { data, isPending, isError, isPlaceholderData } = generated.useListChallenges(
    popularEventsParams(selected),
    { query: { placeholderData: keepPreviousData } },
  );
  const contests = (data?.data.items ?? []).map((challenge) => challengeToContest(challenge, now));
  const panelId = 'home-popular-events-panel';

  return (
    <section aria-labelledby="home-popular-events-title">
      <SectionHeader
        title={<span id="home-popular-events-title">지금 가장 인기있는 이벤트</span>}
        action={<More href={themeHref(selected)}>더보기 →</More>}
      />
      <Tabs role="tablist" aria-label="인기 이벤트 카테고리">
        {CHALLENGE_THEMES.map(({ slug, label }) => (
          <Chip
            key={slug}
            type="button"
            role="tab"
            id={`home-popular-events-tab-${slug}`}
            aria-selected={slug === selected}
            aria-controls={panelId}
            selected={slug === selected}
            onClick={() => setSelected(slug)}
          >
            {label}
          </Chip>
        ))}
      </Tabs>
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`home-popular-events-tab-${selected}`}
        aria-busy={isPlaceholderData || undefined}
      >
        {contests.length > 0 ? (
          <Fade $dim={isPlaceholderData}>
            <DesktopOnly>
              <Grid>
                {contests.map((contest) => (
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
          </Fade>
        ) : isPending ? (
          <SkeletonStatus role="status" aria-label="인기 이벤트를 불러오는 중입니다">
            <DesktopOnly>
              <Grid aria-hidden="true">{renderSkeleton(POPULAR_EVENTS_PER_THEME)}</Grid>
            </DesktopOnly>
            <MobileOnly>
              <Rail aria-hidden="true">{renderSkeleton(POPULAR_EVENTS_PER_THEME)}</Rail>
            </MobileOnly>
          </SkeletonStatus>
        ) : isError ? null : (
          // 조회 실패는 전역 토스트로 알리고, '없다' 문구는 실제 빈 응답에만 보인다.
          <Empty>이 카테고리에 진행 중인 공모전이 없습니다.</Empty>
        )}
      </div>
    </section>
  );
}

const Tabs = styled.div({
  display: 'flex',
  flexWrap: 'nowrap',
  overflowX: 'auto',
  scrollbarWidth: 'none',
  gap: 8,
  margin: '16px 0',
  '& > button': { flexShrink: 0 },
});
// 가장 인기많은 공모전과 같은 5열(간격 16px) 그리드(데스크톱 전용). 모바일은 아래 Rail.
const Grid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
  gap: 16,
});
const Rail = styled.div({
  display: 'flex',
  gap: 8,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '& > *': { flex: '0 0 160px', minWidth: 0 },
});
const Fade = styled.div<{ $dim: boolean }>(({ $dim }) => ({
  opacity: $dim ? 0.5 : 1,
  transition: 'opacity 0.15s ease',
}));
const Empty = styled.p({
  ...textStyle.secondaryText,
  color: c.gray500,
  margin: 0,
  padding: '40px 0',
  textAlign: 'center',
});
const More = styled(Link)({
  ...textStyle.secondaryText,
  color: c.gray500,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
});
