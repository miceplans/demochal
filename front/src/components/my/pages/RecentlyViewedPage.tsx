'use client';
import { useState } from 'react';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { LoadingState } from '@/components/common/LoadingState';
import { MyShell } from '@/components/common/UserShell';
import { DesktopOnly, Stack, Title, Muted } from '@/components/common/Primitives';
import { ContestGrid } from '@/components/contests/ContestCard';
import { ResponsiveContestCard } from '@/components/contests/ResponsiveContestCard';
import { challengeToContest } from '@/components/contests/challenge-to-contest';
import { mobile } from '@/styles/design';

// 최근 본 공모전: 로그인 상태로 상세에 들어간 기록(서버 조회 이력) 기준 최신 20개.
const RECENT_LIMIT = 20;

export function RecentlyViewedPage() {
  // D-day 기준 시각은 마운트 시 한 번만 잡는다(렌더 중 Date.now() 호출 금지).
  const [now] = useState(() => Date.now());
  // 방금 본 공고가 바로 보이도록 진입할 때마다 다시 조회한다(기본 staleTime 30초 무시).
  const { data, isPending, isError } = generated.useListRecentlyViewedChallenges(
    { limit: RECENT_LIMIT },
    { query: { staleTime: 0 } },
  );
  const contests = (data?.status === 200 ? data.data.items : []).map((challenge) =>
    challengeToContest(challenge, now),
  );
  return (
    <MyShell title="최근 본 공모전">
      <Stack>
        <DesktopOnly>
          <Title>최근 본 공모전</Title>
        </DesktopOnly>
        <RecentGrid>
          {contests.map((contest) => (
            <ResponsiveContestCard key={contest.id} contest={contest} />
          ))}
        </RecentGrid>
        {isPending && <LoadingState label="최근 본 공모전을 불러오는 중이에요." />}
        {isError && <Muted>최근 본 공모전을 불러오지 못했어요.</Muted>}
        {!isPending && !isError && contests.length === 0 && <Muted>최근 본 공모전이 없어요.</Muted>}
      </Stack>
    </MyShell>
  );
}

const RecentGrid = styled(ContestGrid)({
  gridTemplateColumns: 'repeat(4,minmax(0,1fr))',
  [mobile]: { gridTemplateColumns: '1fr' },
});
