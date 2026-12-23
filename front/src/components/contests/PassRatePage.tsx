'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { useLoginRedirect } from '@/components/auth/RequireAuth';
import {
  CHALLENGE_THEMES,
  type ChallengeThemeSlug,
} from '@/components/categories/challenge-themes';
import { CardSkeleton, Grid, PageNav } from '@/components/categories/ChallengeListPage';
import { Button, EmptyState, Muted } from '@/components/common/Primitives';
import { SkeletonStatus } from '@/components/common/Skeleton';
import { Content, UserShell } from '@/components/common/UserShell';
import { ScrollRail } from '@/components/ui/ScrollRail';
import { useAuth } from '@/features/auth/AuthProvider';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { challengeToContest } from './challenge-to-contest';
import { EXPLORE_PAGE_SIZE, passRateHref, passRateParams } from './explore-queries';
import { pageWindow } from './page-window';
import { ResponsiveContestCard } from './ResponsiveContestCard';

/**
 * 합격 확률 높은 공모전(/explore/pass-rate). 순서는 서버 sort=passRate(관심분야 일치 + 적은 신청·북마크)가 정한다.
 * 실제 합격률 데이터가 없으므로 확률 수치는 표시하지 않고 정렬 기준을 문구로 밝힌다.
 * 분야·페이지는 주소(?theme=&page=)에만 둬서 상세에서 뒤로 와도 보던 자리로 돌아온다.
 */
export function PassRatePage({ theme, page }: { theme?: ChallengeThemeSlug; page: number }) {
  // D-day 계산 기준 시각은 마운트 시 한 번만 잡는다.
  const [now] = useState(() => Date.now());
  // 분야 칩은 가로로 넘치므로 선택한 분야가 보이게 맞춘다.
  const activeChip = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    activeChip.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [theme]);
  const query = generated.useListChallenges(passRateParams(theme, page));
  const contests = (query.data?.data.items ?? []).map((item) => challengeToContest(item, now));
  const total = query.data?.data.total;
  const totalPages = Math.ceil((total ?? 0) / EXPLORE_PAGE_SIZE);

  return (
    <UserShell title="합격 확률 높은 공모전">
      <Content>
        <Hero>
          <div>
            <h1>합격 확률 높은 공모전</h1>
            <p>신청·북마크가 적어 경쟁이 덜하고, 내 관심분야와 맞는 공모전부터 보여드려요.</p>
            <InterestNotice />
          </div>
          <Image src="/assets/people/banner-contest-percent.webp" alt="" width={112} height={100} />
        </Hero>
        <nav aria-label="분야">
          <ScrollRail as={ThemeRail}>
            {[{ slug: undefined, label: '전체' }, ...CHALLENGE_THEMES].map(({ slug, label }) => (
              <ThemeChip
                key={label}
                ref={slug === theme ? activeChip : undefined}
                href={passRateHref(slug)}
                scroll={false}
                aria-current={slug === theme ? 'page' : undefined}
              >
                {label}
              </ThemeChip>
            ))}
          </ScrollRail>
        </nav>
        <Count aria-live="polite">
          {total !== undefined && `전체 ${total.toLocaleString()}개`}
        </Count>
        {query.isPending && (
          <SkeletonStatus role="status" aria-label="공모전 목록을 불러오는 중입니다">
            <Grid aria-hidden="true">
              {Array.from({ length: 8 }, (_, index) => (
                <CardSkeleton key={index} />
              ))}
            </Grid>
          </SkeletonStatus>
        )}
        {query.isError && <Muted>공모전 목록을 불러오지 못했어요. 새로고침해주세요.</Muted>}
        {contests.length > 0 && (
          <Grid>
            {contests.map((contest) => (
              <ResponsiveContestCard key={contest.id} contest={contest} />
            ))}
          </Grid>
        )}
        {query.isSuccess && contests.length === 0 && <EmptyState />}
        {totalPages > 1 && (
          <PageNav aria-label="페이지 이동">
            {page > 1 && (
              <Link
                href={passRateHref(theme, Math.min(page - 1, totalPages))}
                aria-label="이전 페이지"
              >
                ‹
              </Link>
            )}
            {pageWindow(page, totalPages).map((n) => (
              <Link
                key={n}
                href={passRateHref(theme, n)}
                aria-label={`${n}페이지`}
                aria-current={n === page ? 'page' : undefined}
              >
                {n}
              </Link>
            ))}
            {page < totalPages && (
              <Link href={passRateHref(theme, page + 1)} aria-label="다음 페이지">
                ›
              </Link>
            )}
          </PageNav>
        )}
      </Content>
    </UserShell>
  );
}

/** 관심분야가 순서에 반영됐는지 알려주고, 아직이면 로그인·관심분야 설정으로 안내한다. */
function InterestNotice() {
  const { status } = useAuth();
  const loginRedirect = useLoginRedirect();
  const interests = generated.useGetInterests({ query: { enabled: status === 'authenticated' } });
  if (status === 'unauthenticated') {
    return (
      <Notice>
        로그인하면 관심분야까지 반영해드려요.
        <Button tone="plain" small type="button" onClick={() => loginRedirect('action')}>
          로그인
        </Button>
      </Notice>
    );
  }
  if (status !== 'authenticated' || !interests.isSuccess) return null;
  const categories = interests.data.data.categories ?? [];
  return (
    <Notice>
      {categories.length > 0
        ? `내 관심분야: ${categories.join(', ')}`
        : '관심분야를 설정하면 더 잘 맞는 공모전을 보여드려요.'}
      <Link href="/my/interests">{categories.length > 0 ? '변경' : '관심분야 설정'}</Link>
    </Notice>
  );
}

const Hero = styled.section({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 24,
  padding: '28px 32px',
  borderRadius: 12,
  background: c.lightBlue,
  '& > div': { minWidth: 0 },
  '& > img': { flexShrink: 0 },
  h1: { ...textStyle.display, margin: 0, color: c.gray900 },
  p: { ...textStyle.body, lineHeight: 1.5, margin: '8px 0 0', color: c.gray700 },
  [mobile]: {
    padding: 20,
    gap: 12,
    h1: { ...textStyle.mSectionHeading, margin: 0 },
    p: { ...textStyle.mBodyDetail, lineHeight: 1.5 },
    '& > img': { width: 64, height: 'auto' },
  },
});
const Notice = styled.div({
  ...textStyle.caption,
  lineHeight: 1.5,
  display: 'flex',
  flexWrap: 'wrap',
  columnGap: 8,
  marginTop: 12,
  color: c.gray700,
  'a, button': {
    ...textStyle.caption2,
    padding: 0,
    border: 0,
    background: 'transparent',
    color: c.primary,
    textDecoration: 'underline',
    cursor: 'pointer',
  },
});
const ThemeRail = styled.div({
  display: 'flex',
  gap: 8,
  marginTop: 24,
  overflowX: 'auto',
  scrollbarWidth: 'none',
});
const ThemeChip = styled(Link)({
  ...textStyle.caption,
  flexShrink: 0,
  padding: '8px 16px',
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 24,
  background: c.white,
  color: c.gray700,
  whiteSpace: 'nowrap',
  '&:hover': { background: c.gray50 },
  '&[aria-current=page]': { background: c.primary, borderColor: c.primary, color: c.white },
});
const Count = styled.p({
  ...textStyle.caption,
  minHeight: 20,
  margin: '20px 0 12px',
  color: c.gray500,
});
