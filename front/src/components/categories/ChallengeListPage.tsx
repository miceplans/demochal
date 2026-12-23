'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { SponsoredContestCard } from '@/components/ads/SponsoredContestCard';
import { UserShell } from '@/components/common/UserShell';
import { Shimmer, SkeletonStatus } from '@/components/common/Skeleton';
import { EmptyState, HeartIcon, SectionHeading } from '@/components/common/Primitives';
import { ResponsiveContestCard } from '@/components/contests/ResponsiveContestCard';
import {
  Checkbox,
  ChipFilter,
  FilterGroup,
  FilterSearch,
  RangeNumberInputs,
  toggleValue,
} from '@/components/contests/ExploreFilters';
import {
  EXPLORE_PAGE_SIZE,
  EXPLORE_SORTS,
  exploreChallengeParams,
  initialExploreCategories,
  initialExploreChallengeParams,
  initialExploreOrganizers,
  initialExploreSort,
  initialExploreTargets,
  listPageHref,
  popularTopParams,
  PRIZE_MAX,
  PRIZE_MIN,
} from '@/components/contests/explore-queries';
import { challengeToContest } from '@/components/contests/challenge-to-contest';
import { contestHref } from '@/components/contests/contest-links';
import { pageWindow } from '@/components/contests/page-window';
import { Dropdown } from '@/components/ui/Dropdown';
import { RangeSlider } from '@/components/ui/RangeSlider';
import { ScrollRail } from '@/components/ui/ScrollRail';
import { categories, challengeTargets, organizerTypes, type Contest } from '@/data/user-design';
import { isBookmarkableId, useBookmarks } from '@/features/bookmarks/useBookmarks';
import { splitCategories } from '@/lib/categories';
import { useViewState } from '@/lib/navigation-history';
import { useUserStore } from '@/stores/useUserStore';
import { mobile, colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { CHALLENGE_THEMES, themeHref, themeIcon, type ChallengeTheme } from './challenge-themes';

/**
 * 공모전 목록 화면. theme가 있으면 카테고리 페이지(/categories/[slug]), 없으면 공모전 전체(/explore).
 * 상단 카테고리 탭 + 왼쪽 필터 + 인기 TOP 10 + 목록.
 */
export function ChallengeListPage({
  theme,
  renderedAt,
  initialCategory,
  initialQuery,
  initialSort,
  initialTarget,
  initialOrganizer,
  initialPage = 1,
}: {
  theme?: ChallengeTheme;
  renderedAt: number;
  initialCategory?: string;
  /** `/explore?q=` 진입 시 헤더 검색어로 채울 값(예: 홈 부트캠프 섹션 더보기). */
  initialQuery?: string;
  /** `/explore?sort=` 진입 시 API sort 값. */
  initialSort?: string;
  /** `/explore?target=` 진입 시 참가 대상. */
  initialTarget?: string;
  /** `/explore?organizer=` 진입 시 주최기관 유형. */
  initialOrganizer?: string;
  /** `?page=` 진입 시 기본(필터 없는) 목록의 페이지. */
  initialPage?: number;
}) {
  const storeQuery = useUserStore((s) => s.query);
  const setQuery = useUserStore((s) => s.setQuery);
  // URL 검색어는 헤더 검색창과 같은 스토어 검색어로 넣어, 사용자가 이어서 고치거나 지울 수 있게 한다.
  // 뒤로가기로 돌아온 경우에는 이미 넣은 값이므로, 그 사이 고친 검색어를 덮지 않는다.
  const [appliedQuery, setAppliedQuery] = useViewState('challenges.appliedQuery', '');
  useEffect(() => {
    if (!initialQuery || appliedQuery === initialQuery) return;
    setQuery(initialQuery);
    setAppliedQuery(initialQuery);
  }, [initialQuery, appliedQuery, setQuery, setAppliedQuery]);
  // 헤더 검색은 공모전 전체에만 적용한다(카테고리 페이지는 검색하면 전체로 이동).
  const headerQuery = theme ? '' : storeQuery;
  // 필터 검색은 이 목록(분야) 안에서만 쓰고 헤더 검색창과 공유하지 않는다. API 검색어는 하나라 /explore에서는
  // 나중에 입력한 쪽을 쓴다(헤더 검색어가 바뀌면 필터 검색어를 비워, 되돌려도 되살아나지 않게 한다).
  const [filterSearch, setFilterSearch] = useViewState('challenges.search', {
    headerQuery: '',
    text: '',
  });
  if (filterSearch.headerQuery !== headerQuery) setFilterSearch({ headerQuery, text: '' });
  const filterQuery = filterSearch.headerQuery === headerQuery ? filterSearch.text : '';
  const query = filterQuery || headerQuery;
  const [categoryFilter, setCategoryFilter] = useViewState<string[]>('challenges.categories', () =>
    initialExploreCategories(initialCategory),
  );
  // 카테고리 페이지의 세부 주제. 빈 값이면 전체.
  const [topic, setTopic] = useViewState('challenges.topic', '');
  const [targets, setTargets] = useViewState<string[]>('challenges.targets', () =>
    initialExploreTargets(initialTarget),
  );
  const [organizers, setOrganizers] = useViewState<string[]>('challenges.organizers', () =>
    initialExploreOrganizers(initialOrganizer),
  );
  const [prize, setPrize] = useViewState<[number, number]>('challenges.prize', [
    PRIZE_MIN,
    PRIZE_MAX,
  ]);
  const [includeClosed, setIncludeClosed] = useViewState('challenges.includeClosed', false);
  const [sort, setSort] = useViewState('challenges.sort', () => initialExploreSort(initialSort));
  const [view, setView] = useViewState<'grid' | 'list'>('challenges.view', 'grid');
  const [filtersOpen, setFiltersOpen] = useViewState('challenges.filtersOpen', false);
  const [pageState, setPageState] = useViewState('challenges.page', { key: '', page: 1 });
  const listHeading = useRef<HTMLDivElement>(null);
  // 모바일 탭은 가로로 넘치므로 현재 카테고리 탭이 보이게 맞춘다.
  const activeTab = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    activeTab.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, []);

  const filters = {
    query,
    categories: categoryFilter,
    topic,
    targets,
    organizers,
    prize,
    includeClosed,
    sort,
  };
  // 필터·정렬·검색어가 바뀌면 1페이지로 돌아간다(키가 달라지면 저장된 페이지를 무시).
  const filterKey = JSON.stringify(filters);
  // 필터가 없는 기본 목록은 페이지마다 주소(?page=)가 있다. 크롤러가 목록 전체를 따라가게 번호를 링크로 그린다.
  const isDefaultList =
    JSON.stringify(exploreChallengeParams({ ...filters, page: 1, theme: theme?.slug })) ===
    JSON.stringify(initialExploreChallengeParams(undefined, theme?.slug));
  const page = isDefaultList ? initialPage : pageState.key === filterKey ? pageState.page : 1;
  // 필터를 켜면 주소의 ?page=를 지워, 필터를 해제했을 때 이전 페이지가 아니라 1페이지로 돌아가게 한다.
  const router = useRouter();
  const basePath = theme ? themeHref(theme.slug) : '/explore';
  const hasStalePage = !isDefaultList && initialPage > 1;
  useEffect(() => {
    if (hasStalePage) router.replace(basePath, { scroll: false });
  }, [hasStalePage, basePath, router]);
  const topQuery = generated.useListChallenges(popularTopParams(theme?.slug));
  const listQuery = generated.useListChallenges(
    exploreChallengeParams({ ...filters, page, theme: theme?.slug }),
  );
  const top = (topQuery.data?.data.items ?? []).map((x) => challengeToContest(x, renderedAt));
  const contests = (listQuery.data?.data.items ?? []).map((x) => challengeToContest(x, renderedAt));
  // 전체 챌린지 첫 화면(필터 없는 1페이지)의 첫 줄 맨 오른쪽은 공모전 광고 자리다. 광고가 없으면 일반 목록 그대로 둔다.
  const showAd = !theme && isDefaultList && page === 1;
  const adQuery = generated.useListExploreAds({
    query: { enabled: showAd, meta: { silentError: true } },
  });
  const ad = showAd && adQuery.data?.status === 200 ? adQuery.data.data[0] : undefined;
  const adContest = ad && challengeToContest(ad.challenge, renderedAt);
  // 광고로 띄운 공모전은 목록에서 한 번만 보여준다.
  const listed = contests.filter((contest) => contest.id !== adContest?.id);
  const total = listQuery.data?.data.total;
  const totalPages = Math.ceil((total ?? 0) / EXPLORE_PAGE_SIZE);
  const prizeActive = prize[0] > PRIZE_MIN || prize[1] < PRIZE_MAX;
  const activeFilters =
    targets.length +
    organizers.length +
    (prizeActive ? 1 : 0) +
    (includeClosed ? 1 : 0) +
    categoryFilter.length;
  const resetFilters = () => {
    setCategoryFilter([]);
    setTargets([]);
    setOrganizers([]);
    setPrize([PRIZE_MIN, PRIZE_MAX]);
    setIncludeClosed(false);
  };
  const scrollToList = () =>
    listHeading.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  const pageItem = (target: number, label: string, text: string | number, disabled = false) => {
    const current = text === page ? 'page' : undefined;
    if (isDefaultList && !disabled) {
      return (
        <Link
          key={label}
          href={listPageHref(basePath, target)}
          prefetch={false}
          scroll={false}
          aria-label={label}
          aria-current={current}
          onClick={scrollToList}
        >
          {text}
        </Link>
      );
    }
    return (
      <button
        key={label}
        type="button"
        aria-label={label}
        aria-current={current}
        disabled={disabled}
        onClick={() => {
          setPageState({ key: filterKey, page: target });
          scrollToList();
        }}
      >
        {text}
      </button>
    );
  };
  const renderCard = (contest: Contest) => (
    <ResponsiveContestCard
      key={contest.id}
      contest={contest}
      desktop={view === 'list' ? 'row' : 'card'}
    />
  );
  const topTitle = theme ? `${theme.label} 인기 TOP 10` : '인기 TOP 10';

  return (
    <UserShell headerLine={false}>
      <Tabs aria-label="카테고리">
        <ScrollRail as={TabRail}>
          <Tab
            href="/explore"
            ref={theme ? undefined : activeTab}
            aria-current={theme ? undefined : 'page'}
          >
            전체
          </Tab>
          {CHALLENGE_THEMES.map(({ slug, label }) => (
            <Tab
              key={slug}
              ref={slug === theme?.slug ? activeTab : undefined}
              href={themeHref(slug)}
              aria-current={slug === theme?.slug ? 'page' : undefined}
            >
              <Image src={themeIcon(slug)} alt="" width={20} height={20} />
              {label}
            </Tab>
          ))}
        </ScrollRail>
      </Tabs>
      <Layout>
        <Sidebar>
          {theme && (
            <SideBox>
              <h2>{theme.label}</h2>
              <SubList role="group" aria-label="세부 주제">
                {['', ...theme.topics].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={topic === value}
                    onClick={() => setTopic(value)}
                  >
                    {value || '전체'}
                  </button>
                ))}
              </SubList>
            </SideBox>
          )}
          <FilterToggle
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            필터{activeFilters > 0 ? ` ${activeFilters}` : ''}
          </FilterToggle>
          <FilterBox $open={filtersOpen}>
            <FilterHead>
              <h3>필터</h3>
              {activeFilters > 0 && (
                <button type="button" onClick={resetFilters}>
                  초기화
                </button>
              )}
            </FilterHead>
            <FilterSearch
              value={filterQuery}
              onChange={(text) => setFilterSearch({ headerQuery, text })}
            />
            {!theme && (
              <FilterGroup title="분야">
                <ChipFilter
                  ariaLabel="분야"
                  options={categories}
                  selected={categoryFilter}
                  onToggle={(value) => setCategoryFilter((list) => toggleValue(list, value))}
                />
              </FilterGroup>
            )}
            <FilterGroup title="참가 대상">
              <ChipFilter
                ariaLabel="참가 대상"
                options={challengeTargets}
                selected={targets}
                onToggle={(value) => setTargets((list) => toggleValue(list, value))}
              />
            </FilterGroup>
            <FilterGroup title="주최기관">
              <ChipFilter
                ariaLabel="주최기관"
                options={organizerTypes}
                selected={organizers}
                onToggle={(value) => setOrganizers((list) => toggleValue(list, value))}
              />
            </FilterGroup>
            <FilterGroup title="상금">
              <RangeNumberInputs
                min={PRIZE_MIN}
                max={PRIZE_MAX}
                value={prize}
                onChange={setPrize}
                unit="만원"
                minAriaLabel="상금 최솟값 입력"
                maxAriaLabel="상금 최댓값 입력"
              />
              <RangeSlider
                min={PRIZE_MIN}
                max={PRIZE_MAX}
                step={500}
                value={prize}
                onChange={setPrize}
                minAriaLabel="상금 최솟값"
                maxAriaLabel="상금 최댓값"
              />
            </FilterGroup>
            <Checkbox
              label="마감된 챌린지 포함"
              checked={includeClosed}
              onChange={setIncludeClosed}
            />
          </FilterBox>
        </Sidebar>
        <Main>
          {/* 검색 중에는 검색 결과가 바로 보이도록 인기 순위를 숨긴다. */}
          {query ? null : topQuery.isPending ? (
            <section>
              <SectionHeading>{topTitle}</SectionHeading>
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
            top.length > 0 && <TopTen title={topTitle} contests={top} />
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
                  onChange={setSort}
                  options={EXPLORE_SORTS.map(({ label }) => ({
                    value: label,
                    label: `${label}순`,
                  }))}
                />
                <ViewToggle role="group" aria-label="보기 방식">
                  <button
                    type="button"
                    aria-label="그리드로 보기"
                    aria-pressed={view === 'grid'}
                    onClick={() => setView('grid')}
                  >
                    <GridIcon />
                  </button>
                  <button
                    type="button"
                    aria-label="목록으로 보기"
                    aria-pressed={view === 'list'}
                    onClick={() => setView('list')}
                  >
                    <ListIcon />
                  </button>
                </ViewToggle>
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
              <Grid $list={view === 'list'} $ad={Boolean(adContest)}>
                {listed.slice(0, AD_INDEX).map(renderCard)}
                {ad && adContest && (
                  <AdCell key={ad.adId} $list={view === 'list'}>
                    <SponsoredContestCard
                      adId={ad.adId}
                      contest={adContest}
                      desktop={view === 'list' ? 'row' : 'card'}
                    />
                  </AdCell>
                )}
                {listed.slice(AD_INDEX).map(renderCard)}
              </Grid>
            )}
            {listQuery.isSuccess && contests.length === 0 && <EmptyState />}
            {totalPages > 1 && (
              <PageNav aria-label="페이지 이동">
                {pageItem(page - 1, '이전 페이지', '‹', page <= 1)}
                {pageWindow(page, totalPages).map((n) => pageItem(n, `${n}페이지`, n))}
                {pageItem(page + 1, '다음 페이지', '›', page >= totalPages)}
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
      <Link href={contestHref(contest.id, contest.publicNo)}>
        <div className="artwork">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다.
            <img src={src} alt={contest.title} />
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
// 데스크톱 4열 그리드의 첫 줄 맨 오른쪽 칸.
const AD_INDEX = 3;

// 좌우 끝은 헤더 기준선(1200px)과 맞춘다.
const Tabs = styled.nav({
  borderBottom: `0.5px solid ${c.gray200}`,
  padding: '0 24px',
  [mobile]: { padding: 0 },
});
const TabRail = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  gap: 16,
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
  scrollbarWidth: 'thin',
  [mobile]: { position: 'static', maxHeight: 'none', overflowY: 'visible', gap: 12 },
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
// 모바일은 목록이 먼저 보이도록 '필터' 버튼으로 접어 둔다.
const FilterToggle = styled.button({
  ...textStyle.buttonLabel,
  display: 'none',
  height: 40,
  flexShrink: 0,
  borderRadius: 8,
  border: `0.5px solid ${c.gray200}`,
  background: c.white,
  color: c.gray700,
  cursor: 'pointer',
  [mobile]: { display: 'block' },
});
const FilterBox = styled(SideBox, { shouldForwardProp: (prop) => prop !== '$open' })<{
  $open: boolean;
}>(({ $open }) => ({ gap: 20, [mobile]: { display: $open ? 'flex' : 'none', gap: 20 } }));
const FilterHead = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  button: {
    ...textStyle.caption,
    height: 28,
    padding: '0 10px',
    border: `0.5px solid ${c.gray200}`,
    borderRadius: 6,
    background: c.white,
    color: c.gray700,
    cursor: 'pointer',
    transition: 'background 0.15s ease, border-color 0.15s ease',
  },
  'button:hover': { background: c.gray50, borderColor: c.gray300 },
  'button:focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: 2 },
});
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
    background: 'transparent',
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
export const Grid = styled('div', {
  shouldForwardProp: (prop) => prop !== '$list' && prop !== '$ad',
})<{
  $list?: boolean;
  /** 광고 칸(AdCell)이 있으면 모바일에서 첫 공모전을 광고 앞에 둔다. */
  $ad?: boolean;
}>(({ $list, $ad }) => ({
  display: 'grid',
  gridTemplateColumns: $list ? 'minmax(0, 1fr)' : 'repeat(4, minmax(0, 1fr))',
  gap: $list ? 12 : 16,
  [mobile]: {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: 8,
    // 카드 하나가 데스크톱·모바일용 div 두 개라 앞의 두 개가 첫 공모전이다.
    ...($ad ? { '& > div:nth-of-type(-n + 2)': { order: -2 } } : {}),
  },
}));
// 모바일(2열)은 첫 줄 오른쪽인 두 번째 칸, 데스크톱 목록 보기(1열)는 첫 줄로 옮긴다.
const AdCell = styled('div', { shouldForwardProp: (prop) => prop !== '$list' })<{
  $list: boolean;
}>(({ $list }) => ({
  display: 'grid',
  minWidth: 0,
  order: $list ? -1 : 0,
  [mobile]: { order: -1 },
}));
const ViewToggle = styled.div({
  display: 'flex',
  gap: 2,
  padding: 2,
  borderRadius: 8,
  border: `0.5px solid ${c.gray200}`,
  button: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    padding: 0,
    border: 0,
    borderRadius: 6,
    background: 'transparent',
    color: c.gray500,
    cursor: 'pointer',
  },
  'button[aria-pressed=true]': { background: c.gray100, color: c.gray900 },
  [mobile]: { display: 'none' },
});
function GridIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.2" />
      <rect x="9" y="1.5" width="5.5" height="5.5" rx="1.2" />
      <rect x="1.5" y="9" width="5.5" height="5.5" rx="1.2" />
      <rect x="9" y="9" width="5.5" height="5.5" rx="1.2" />
    </svg>
  );
}
function ListIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="1.5" y="2" width="13" height="3" rx="1" />
      <rect x="1.5" y="6.5" width="13" height="3" rx="1" />
      <rect x="1.5" y="11" width="13" height="3" rx="1" />
    </svg>
  );
}
export const CardSkeleton = styled(Shimmer)({
  height: 'auto',
  aspectRatio: '298 / 416',
  borderRadius: 12,
});
export const PageNav = styled.nav({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 4,
  marginTop: 40,
  'button, a': {
    ...textStyle.caption,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
    textDecoration: 'none',
    minWidth: 32,
    height: 32,
    padding: '0 8px',
    border: 0,
    borderRadius: 8,
    background: 'transparent',
    color: c.gray700,
    cursor: 'pointer',
  },
  'button:hover:not(:disabled), a:hover': { background: c.gray50 },
  '[aria-current=page], a[aria-current=page]:hover': { background: c.primary, color: c.white },
  'button:disabled': { color: c.gray300, cursor: 'default' },
});
