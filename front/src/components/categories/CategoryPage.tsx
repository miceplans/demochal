'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { UserShell } from '@/components/common/UserShell';
import { Shimmer, SkeletonStatus } from '@/components/common/Skeleton';
import { EmptyState, HeartIcon, SectionHeading } from '@/components/common/Primitives';
import { ResponsiveContestCard } from '@/components/contests/ResponsiveContestCard';
import { ChipFilter, toggleValue } from '@/components/contests/ExploreFilters';
import { challengeToContest } from '@/components/contests/challenge-to-contest';
import { contestHref } from '@/components/contests/contest-links';
import { pageWindow } from '@/components/contests/page-window';
import { Dropdown } from '@/components/ui/Dropdown';
import { ScrollRail } from '@/components/ui/ScrollRail';
import { challengeTargets, type Contest } from '@/data/user-design';
import { isBookmarkableId, useBookmarks } from '@/features/bookmarks/useBookmarks';
import { splitCategories } from '@/lib/categories';
import { mobile, colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import {
  CHALLENGE_THEMES,
  THEME_PAGE_SIZE,
  THEME_SORTS,
  themeHref,
  themeIcon,
  themeListParams,
  themeTopParams,
  type ChallengeTheme,
  type ThemeSort,
} from './challenge-themes';

/** 카테고리 페이지: 상단 카테고리 탭 + 왼쪽 세부 분야·필터 + 인기 TOP 10 + 전체 목록. */
export function CategoryPage({ theme, renderedAt }: { theme: ChallengeTheme; renderedAt: number }) {
  const [category, setCategory] = useState('');
  const [targets, setTargets] = useState<string[]>([]);
  const [sort, setSort] = useState<ThemeSort>('deadline');
  const [page, setPage] = useState(1);
  const listHeading = useRef<HTMLDivElement>(null);
  // 모바일 탭은 가로로 넘치므로 현재 카테고리 탭이 보이게 맞춘다.
  const activeTab = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    activeTab.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, []);

  const topQuery = generated.useListChallenges(themeTopParams(theme.slug));
  const listQuery = generated.useListChallenges(
    themeListParams(theme.slug, { category, targets, sort, page }),
  );
  const top = (topQuery.data?.data.items ?? []).map((x) => challengeToContest(x, renderedAt));
  const contests = (listQuery.data?.data.items ?? []).map((x) => challengeToContest(x, renderedAt));
  const total = listQuery.data?.data.total;
  const totalPages = Math.ceil((total ?? 0) / THEME_PAGE_SIZE);

  const selectCategory = (value: string) => {
    setCategory(value);
    setPage(1);
  };
  const goToPage = (next: number) => {
    setPage(next);
    listHeading.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  return (
    <UserShell>
      <Tabs aria-label="카테고리">
        <ScrollRail as={TabRail}>
          {CHALLENGE_THEMES.map(({ slug, label }) => (
            <Tab
              key={slug}
              ref={slug === theme.slug ? activeTab : undefined}
              href={themeHref(slug)}
              aria-current={slug === theme.slug ? 'page' : undefined}
            >
              <Image src={themeIcon(slug)} alt="" width={20} height={20} />
              {label}
            </Tab>
          ))}
        </ScrollRail>
      </Tabs>
      <Layout>
        <Sidebar>
          <SideBox>
            <h2>{theme.label}</h2>
            <SubList role="group" aria-label="세부 분야">
              {['', ...theme.categories].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={category === value}
                  onClick={() => selectCategory(value)}
                >
                  {value || '전체'}
                </button>
              ))}
            </SubList>
          </SideBox>
          <TargetBox>
            <h3>참가 대상</h3>
            <ChipFilter
              pill
              ariaLabel="참가 대상"
              options={challengeTargets}
              selected={targets}
              onToggle={(value) => {
                setTargets((list) => toggleValue(list, value));
                setPage(1);
              }}
            />
          </TargetBox>
        </Sidebar>
        <Main>
          {topQuery.isPending ? (
            <section>
              <SectionHeading>{theme.label} 인기 TOP 10</SectionHeading>
              <SkeletonStatus role="status" aria-label="인기 공모전을 불러오는 중입니다">
                <TopRail aria-hidden="true">
                  {Array.from({ length: 3 }, (_, index) => (
                    <TopCard key={index}>
                      <Shimmer className="artwork" />
                    </TopCard>
                  ))}
                </TopRail>
              </SkeletonStatus>
            </section>
          ) : (
            top.length > 0 && <TopTen title={`${theme.label} 인기 TOP 10`} contests={top} />
          )}
          <section>
            <ListHeader ref={listHeading}>
              <SectionHeading>전체 공모전</SectionHeading>
              <div className="end">
                {total !== undefined && <span>전체 {total.toLocaleString()}개</span>}
                <Dropdown
                  aria-label="정렬"
                  size="S"
                  width="auto"
                  value={sort}
                  onChange={(value) => {
                    setSort(value as ThemeSort);
                    setPage(1);
                  }}
                  options={THEME_SORTS.map(({ label, value }) => ({ label, value }))}
                />
              </div>
            </ListHeader>
            {listQuery.isPending ? (
              <SkeletonStatus role="status" aria-label="공모전 목록을 불러오는 중입니다">
                <Grid aria-hidden="true">
                  {Array.from({ length: 8 }, (_, index) => (
                    <CardSkeleton key={index} />
                  ))}
                </Grid>
              </SkeletonStatus>
            ) : (
              <Grid>
                {contests.map((contest) => (
                  <ResponsiveContestCard key={contest.id} contest={contest} />
                ))}
              </Grid>
            )}
            {listQuery.isSuccess && contests.length === 0 && <EmptyState />}
            {totalPages > 1 && (
              <PageNav aria-label="페이지 이동">
                <button
                  type="button"
                  aria-label="이전 페이지"
                  disabled={page <= 1}
                  onClick={() => goToPage(page - 1)}
                >
                  ‹
                </button>
                {pageWindow(page, totalPages).map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n}페이지`}
                    aria-current={n === page ? 'page' : undefined}
                    onClick={() => goToPage(n)}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="다음 페이지"
                  disabled={page >= totalPages}
                  onClick={() => goToPage(page + 1)}
                >
                  ›
                </button>
              </PageNav>
            )}
          </section>
        </Main>
      </Layout>
    </UserShell>
  );
}

/** 순위가 붙은 인기 공모전 레일. 화살표는 제목 오른쪽에 두고 한 화면(3장)씩 넘긴다. */
function TopTen({ title, contests }: { title: string; contests: Contest[] }) {
  const rail = useRef<HTMLOListElement>(null);
  const [edge, setEdge] = useState({ prev: false, next: false });
  const update = useCallback(() => {
    const el = rail.current;
    if (!el) return;
    setEdge({
      prev: el.scrollLeft > 1,
      next: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
    });
  }, []);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [update]);
  const move = (dir: -1 | 1) => {
    const el = rail.current;
    el?.scrollBy({ left: dir * (el.clientWidth + TOP_GAP), behavior: 'smooth' });
  };
  return (
    <section aria-labelledby="category-top-title">
      <TopHeader>
        <SectionHeading id="category-top-title">{title}</SectionHeading>
        <div className="arrows">
          <button
            type="button"
            aria-label="이전 순위 보기"
            disabled={!edge.prev}
            onClick={() => move(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="다음 순위 보기"
            disabled={!edge.next}
            onClick={() => move(1)}
          >
            ›
          </button>
        </div>
      </TopHeader>
      <TopRail ref={rail} onScroll={update}>
        {contests.map((contest, index) => (
          <TopItem key={contest.id} contest={contest} rank={index + 1} />
        ))}
      </TopRail>
    </section>
  );
}

function TopItem({ contest, rank }: { contest: Contest; rank: number }) {
  const { bookmarks, toggleBookmark, isToggling } = useBookmarks();
  const saved = bookmarks.some((challenge) => challenge.id === contest.id);
  const src = contest.thumbnailUrl ?? contest.posterUrl;
  return (
    <TopCard>
      <Link href={contestHref(contest.id)}>
        <div className="artwork">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다.
            <img src={src} alt="" />
          ) : null}
        </div>
        <div className="info">
          <span className="rank">{rank}</span>
          <div className="text">
            <h3>{contest.title}</h3>
            <p>
              <span>{splitCategories(contest.category).join(' · ')}</span>
              <i aria-hidden="true" />
              <b>D-{contest.days}</b>
            </p>
          </div>
        </div>
      </Link>
      <button
        type="button"
        className="bookmark"
        aria-label={`${contest.title} 북마크`}
        aria-pressed={saved}
        disabled={!isBookmarkableId(contest.id) || isToggling}
        onClick={() => toggleBookmark(contest.id)}
      >
        <HeartIcon filled={saved} size={16} />
      </button>
    </TopCard>
  );
}

const TOP_GAP = 16;

// 좌우 끝은 헤더 기준선(1200px)과 맞춘다.
const Tabs = styled.nav({
  borderBottom: `0.5px solid ${c.gray200}`,
  padding: '0 24px',
  [mobile]: { padding: 0 },
});
const TabRail = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  gap: 20,
  maxWidth: 1200,
  margin: '0 auto',
  overflowX: 'auto',
  scrollbarWidth: 'none',
  [mobile]: { padding: '0 16px' },
});
const Tab = styled(Link)({
  ...textStyle.bodySmall2,
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '14px 4px',
  color: c.gray700,
  whiteSpace: 'nowrap',
  borderBottom: '2px solid transparent',
  '&:hover': { color: c.gray900 },
  '&[aria-current=page]': { color: c.gray900, borderBottomColor: c.gray900 },
});
const Layout = styled.div({
  display: 'grid',
  gridTemplateColumns: '240px minmax(0, 1fr)',
  alignItems: 'start',
  gap: 40,
  maxWidth: 1248,
  margin: '0 auto',
  padding: '32px 24px 100px',
  boxSizing: 'border-box',
  [mobile]: { gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, padding: '20px 16px 40px' },
});
const Sidebar = styled.aside({
  display: 'flex',
  flexDirection: 'column',
  gap: 24,
  minWidth: 0,
  position: 'sticky',
  top: 24,
  // 화면이 낮으면 사이드바 안에서 스크롤한다.
  maxHeight: 'calc(100vh - 48px)',
  overflowY: 'auto',
  scrollbarWidth: 'none',
  [mobile]: { position: 'static', maxHeight: 'none', gap: 12 },
});
const SideBox = styled.div({
  flexShrink: 0,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 12,
  padding: 20,
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  h2: { ...textStyle.h2_2, margin: 0 },
  h3: { ...textStyle.h3, margin: 0 },
  [mobile]: { padding: 14, gap: 10 },
});
// 모바일은 목록이 먼저 보이도록 세부 분야만 남긴다.
const TargetBox = styled(SideBox)({ [mobile]: { display: 'none' } });
const SubList = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  button: {
    ...textStyle.bodySmall,
    width: '100%',
    padding: '8px 0',
    border: 0,
    background: 'transparent',
    color: c.gray700,
    textAlign: 'left',
    cursor: 'pointer',
  },
  'button:hover': { color: c.gray900 },
  'button[aria-pressed=true]': { ...textStyle.bodySmall2, color: c.primary },
  [mobile]: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    button: { width: 'auto', padding: '4px 0' },
  },
});
const Main = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 60,
  minWidth: 0,
  h2: { margin: 0 },
  [mobile]: { gap: 32 },
});
const TopHeader = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  minHeight: 32,
  '.arrows': { display: 'flex', gap: 8 },
  '.arrows button': {
    width: 32,
    height: 32,
    padding: 0,
    borderRadius: '50%',
    border: `0.5px solid ${c.gray200}`,
    background: c.white,
    color: c.gray700,
    cursor: 'pointer',
    ...textStyle.h2_2,
    lineHeight: 1,
  },
  '.arrows button:disabled': { color: c.gray300, cursor: 'default' },
  [mobile]: { '.arrows': { display: 'none' } },
});
const TopRail = styled.ol({
  listStyle: 'none',
  display: 'flex',
  gap: TOP_GAP,
  margin: '16px 0 0',
  padding: 0,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  scrollSnapType: 'x mandatory',
});
const TopCard = styled.li({
  position: 'relative',
  flex: `0 0 calc((100% - ${TOP_GAP * 2}px) / 3)`,
  minWidth: 0,
  scrollSnapAlign: 'start',
  a: { display: 'block' },
  '.artwork': {
    height: 'auto',
    aspectRatio: '16 / 10',
    borderRadius: 12,
    background: c.gray100,
    overflow: 'hidden',
  },
  '.artwork img': {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    objectPosition: 'top',
    display: 'block',
  },
  '.bookmark': {
    position: 'absolute',
    top: 10,
    right: 10,
    display: 'flex',
    padding: 7,
    border: 0,
    borderRadius: '50%',
    background: c.white,
    cursor: 'pointer',
  },
  '.info': { display: 'flex', gap: 10, marginTop: 12 },
  '.rank': { ...textStyle.display, color: c.gray900, minWidth: 28, textAlign: 'center' },
  '.text': { minWidth: 0, flex: 1 },
  h3: {
    ...textStyle.h3,
    lineHeight: 1.4,
    margin: 0,
    color: c.gray900,
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  },
  p: {
    ...textStyle.metaText,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    margin: '6px 0 0',
    color: c.gray500,
  },
  'p span': { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 },
  'p i': { width: 1, height: 10, background: c.gray200, flexShrink: 0 },
  'p b': { ...textStyle.mCounterText, color: c.primary, flexShrink: 0 },
  [mobile]: { flex: '0 0 72%' },
});
const ListHeader = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginBottom: 16,
  scrollMarginTop: 16,
  '.end': { display: 'flex', alignItems: 'center', gap: 12 },
  '.end > span': { ...textStyle.caption, color: c.gray500, whiteSpace: 'nowrap' },
});
const Grid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  gap: 16,
  [mobile]: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 },
});
const CardSkeleton = styled(Shimmer)({
  height: 'auto',
  aspectRatio: '298 / 416',
  borderRadius: 12,
});
const PageNav = styled.nav({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 4,
  marginTop: 40,
  button: {
    ...textStyle.caption,
    minWidth: 32,
    height: 32,
    padding: '0 8px',
    border: 0,
    borderRadius: 8,
    background: 'transparent',
    color: c.gray700,
    cursor: 'pointer',
  },
  'button:hover:not(:disabled)': { background: c.gray50 },
  'button[aria-current=page]': { background: c.primary, color: c.white },
  'button:disabled': { color: c.gray300, cursor: 'default' },
});
