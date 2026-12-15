'use client';
import { useState } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { useLoginRedirect } from '@/components/auth/RequireAuth';
import { ContestCard } from '@/components/contests/ContestCard';
import { challengeToContest } from '@/components/contests/challenge-to-contest';
import { contestHref } from '@/components/contests/contest-links';
import { useAuth } from '@/features/auth/AuthProvider';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { Button } from './Primitives';

// 헤더 탭 메뉴에서 한 줄(5개)로 보여 주고, 나머지는 /my/recent에서 본다.
const MENU_RECENT_LIMIT = 5;

/** 헤더 탭 메뉴 '최근 본 공모전' 패널: 로그인 사용자의 최근 조회 공모전 카드. */
export function RecentViewedMenuPanel({ onNavigate }: { onNavigate: () => void }) {
  const { status } = useAuth();
  const signedIn = status === 'authenticated';
  return (
    <Wrap>
      <Head>
        <h2>최근 본 공모전</h2>
        {signedIn && (
          <Link href="/my/recent" onClick={onNavigate}>
            전체 보기 →
          </Link>
        )}
      </Head>
      {signedIn ? <RecentCards onNavigate={onNavigate} /> : <SignedOut onNavigate={onNavigate} />}
    </Wrap>
  );
}

function RecentCards({ onNavigate }: { onNavigate: () => void }) {
  // D-day 기준 시각은 마운트 시 한 번만 잡는다(렌더 중 Date.now() 호출 금지).
  const [now] = useState(() => Date.now());
  // 방금 본 공고가 바로 보이도록 탭을 열 때마다 다시 조회한다.
  const { data, isPending, isError } = generated.useListRecentlyViewedChallenges(
    { limit: MENU_RECENT_LIMIT },
    { query: { staleTime: 0 } },
  );
  const contests = (data?.status === 200 ? data.data.items : []).map((challenge) =>
    challengeToContest(challenge, now),
  );
  if (isPending) return <Message role="status">최근 본 공모전을 불러오는 중이에요.</Message>;
  if (isError) return <Message>최근 본 공모전을 불러오지 못했어요.</Message>;
  if (contests.length === 0) return <Message>최근 본 공모전이 없어요.</Message>;
  return (
    // 카드 안 링크를 누르면 메뉴를 닫는다.
    <Cards onClick={(e) => (e.target as HTMLElement).closest('a') && onNavigate()}>
      {contests.map((contest) => (
        <ContestCard
          key={contest.id}
          contest={contest}
          href={contestHref(contest.id, contest.publicNo)}
          variant="poster"
        />
      ))}
    </Cards>
  );
}

function SignedOut({ onNavigate }: { onNavigate: () => void }) {
  const toLogin = useLoginRedirect();
  return (
    <Message>
      로그인하면 최근 본 공모전을 볼 수 있어요.
      <Button
        type="button"
        small
        onClick={() => {
          onNavigate();
          toLogin('action');
        }}
      >
        로그인
      </Button>
    </Message>
  );
}

const Wrap = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  flex: 1,
  minWidth: 0,
  paddingLeft: 10,
});
const Head = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  '& h2': {
    ...textStyle.subtitle,
    lineHeight: 'normal',
    margin: 0,
    padding: '8px 10px',
    color: c.gray500,
  },
  '& a': { ...textStyle.caption, color: c.gray500, padding: '8px 10px' },
  '& a:hover': { color: c.gray900 },
});
const Cards = styled.div({
  display: 'grid',
  gridTemplateColumns: `repeat(${MENU_RECENT_LIMIT}, minmax(0, 1fr))`,
  gap: 12,
  padding: '4px 10px 0',
});
const Message = styled.p({
  ...textStyle.bodySmall,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  flex: 1,
  margin: 0,
  color: c.gray500,
});
