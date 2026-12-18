'use client';

import { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { generated } from '@semochal/api-client';
import { Shimmer, SkeletonStatus } from '@/components/common/Skeleton';
import styled from '@emotion/styled';
import { formatDateDotKst } from '@/lib/date';
import { siteHref } from '@/lib/biz';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { PostingStats } from './PostingStats';
import {
  BizContent,
  BizLink,
  OutlineButton,
  PrimaryButton,
  SectionHeader,
  SectionTitle,
  useBizHref,
} from '@/components/biz/BizShell';
import { FilterBar, SearchInput, Segments, BIZ_RADIUS } from '@/components/biz/BizUi';
import { Dropdown } from '@/components/ui/Dropdown';
import { apiErrorMessage } from '@/lib/api-error';
import { contestFacts } from '@/components/contests/contestFacts';
import { splitCategories } from '@/lib/categories';

const PAGE_SIZE = 40;
// 접수 기간은 KST 날짜로 표시한다(UTC로 자르면 자정 무렵 하루가 어긋난다).
const formatDate = (iso: string) => formatDateDotKst(iso);
const subscribeNoop = () => () => {};
const daysLeft = (endDate: string, now: number) =>
  Math.ceil((new Date(endDate).getTime() - now) / 86_400_000);

export function BizPostingsPage() {
  const hrefOf = useBizHref();
  const challengesQuery = generated.useListMyChallengesInfinite(
    { limit: PAGE_SIZE },
    {
      query: {
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last) =>
          last.status === 200 ? (last.data.nextCursor ?? undefined) : undefined,
      },
    },
  );
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = challengesQuery;
  const loadedItems = useMemo(
    () =>
      (challengesQuery.data?.pages ?? []).flatMap((page) =>
        page.status === 200 ? (page.data.items ?? []) : [],
      ),
    [challengesQuery.data],
  );
  // 서버와 첫 클라이언트 렌더에서는 시각에 따라 달라지는 분류를 보류한다.
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const items = mounted ? loadedItems : [];
  const loading = !mounted || challengesQuery.isPending;
  // 다음 페이지만 실패했으면 이미 받은 목록은 그대로 두고 목록 끝에서 다시 시도하게 한다.
  const error =
    challengesQuery.isError && !challengesQuery.data
      ? apiErrorMessage(
          challengesQuery.error,
          '공고를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.',
        )
      : null;
  const [selectedId, setSelectedId] = useState('');
  const [keyword, setKeyword] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  // 목록 끝에 가까워지면 다음 공고를 이어서 불러온다. 실패하면 멈추고 '다시 시도'를 보여준다.
  const listEndRef = useRef<HTMLDivElement>(null);
  const canLoadMore = mounted && hasNextPage && !isFetchingNextPage && !isFetchNextPageError;
  useEffect(() => {
    const end = listEndRef.current;
    if (!end || !canLoadMore) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void fetchNextPage();
      },
      { rootMargin: '800px 0px' },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [canLoadMore, fetchNextPage]);
  const groups = [
    {
      key: 'open',
      label: '운영중인 공고',
      items: items.filter(
        (i) => new Date(i.startDate).getTime() <= now && daysLeft(i.endDate, now) >= 0,
      ),
    },
    {
      key: 'upcoming',
      label: '오픈 예정 공고',
      items: items.filter((i) => new Date(i.startDate).getTime() > now),
    },
    {
      key: 'closed',
      label: '마감된 공고',
      items: items.filter(
        (i) => new Date(i.startDate).getTime() <= now && daysLeft(i.endDate, now) < 0,
      ),
    },
  ];
  const term = keyword.trim().toLowerCase();
  const visibleGroups = groups
    .filter((g) => groupFilter === 'all' || g.key === groupFilter)
    .map((g) => ({
      ...g,
      items: term ? g.items.filter((i) => i.title.toLowerCase().includes(term)) : g.items,
    }));
  const facts = contestFacts(selected);
  const poster = selected?.posterUrl ?? selected?.thumbnailUrl;
  return (
    <BizContent>
      {loading && (
        <SkeletonStatus role="status" aria-label="공고를 불러오는 중입니다">
          <PostingsSkeletonGrid aria-hidden="true">
            {Array.from({ length: 3 }, (_, index) => (
              <PostingSkeletonCard key={index} data-skeleton-card>
                <Shimmer className="thumb" />
                <div className="body">
                  <Shimmer className="title" />
                  <Shimmer className="meta" />
                </div>
              </PostingSkeletonCard>
            ))}
          </PostingsSkeletonGrid>
        </SkeletonStatus>
      )}
      {error && <Message role="alert">{error}</Message>}
      {!loading && !error && !selected && (
        <EmptyState aria-label="등록 공고 없음">
          <Message>등록된 공고가 없습니다.</Message>
          <EmptyActions>
            <BizLink href="/applications">
              <OutlineButton as="span">지원자 관리</OutlineButton>
            </BizLink>
            <PrimaryButton onClick={() => (window.location.href = hrefOf('/postings/new'))}>
              챌린지 추가
            </PrimaryButton>
          </EmptyActions>
        </EmptyState>
      )}
      {selected && (
        <>
          <section aria-label="공고 성과 요약">
            <Picker>
              공고별 통계
              <Dropdown
                aria-label="통계 공고 선택"
                scrollable
                width="min(100%, 340px)"
                value={selected.id}
                options={items.map((item) => ({
                  value: item.id,
                  label: `${item.title} · ${formatDate(item.startDate)}`,
                }))}
                onChange={setSelectedId}
                onReachEnd={() => {
                  if (canLoadMore) void fetchNextPage();
                }}
              />
            </Picker>
            <HeaderRow>
              <Thumb aria-hidden>
                {poster ? <Cover src={poster} alt="" /> : <span>{facts.title.slice(0, 1)}</span>}
              </Thumb>
              <HeaderInfo>
                <div style={{ display: 'grid', gap: 10 }}>
                  <PostingTitle>{facts.title}</PostingTitle>
                  <PostingOrg>{facts.org}</PostingOrg>
                </div>
                <Facts>
                  {facts.factRows.map(({ label, value, href }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        {href ? (
                          <a href={href} target="_blank" rel="noopener noreferrer">
                            {value}
                          </a>
                        ) : (
                          value
                        )}
                      </dd>
                    </div>
                  ))}
                </Facts>
                <ActionRow>
                  <EditLink href={`/postings/${selected.id}`}>공고 수정</EditLink>
                  <ViewLink href={siteHref(`/contests/${selected.publicNo ?? selected.id}`)}>
                    자세히 보기
                  </ViewLink>
                </ActionRow>
              </HeaderInfo>
            </HeaderRow>
          </section>

          <PostingStats id={selected.id} />

          <section aria-label="내가 게시한 공고">
            <SectionHeader style={{ marginBottom: 28 }}>
              <SectionTitle>내가 게시한 공고</SectionTitle>
              <HeaderActions>
                <BizLink href="/applications">
                  <OutlineButton as="span">지원자 관리</OutlineButton>
                </BizLink>
                <PrimaryButton onClick={() => (window.location.href = hrefOf('/postings/new'))}>
                  챌린지 추가
                </PrimaryButton>
              </HeaderActions>
            </SectionHeader>
            <FilterBar style={{ marginBottom: 24 }}>
              <SearchInput
                type="search"
                aria-label="공고 검색"
                placeholder="공고명으로 검색"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
              <Segments
                label="공고 상태"
                options={GROUP_FILTERS}
                value={groupFilter}
                onChange={setGroupFilter}
              />
            </FilterBar>
            {visibleGroups.map((g) =>
              g.items.length === 0 && g.key !== 'open' && groupFilter !== g.key ? null : (
                <PostingGroup key={g.key} aria-label={g.label}>
                  <GroupTitle>
                    {g.label}{' '}
                    <GroupCount>
                      {g.items.length}
                      {/* 아직 다 불러오지 않았으면 전체 개수가 아니라는 뜻으로 +를 붙인다. */}
                      {hasNextPage && '+'}
                    </GroupCount>
                  </GroupTitle>
                  {g.items.length === 0 ? (
                    <Message>
                      {term
                        ? `'${keyword.trim()}'에 맞는 ${g.label}가 없습니다.`
                        : `${g.label}가 없습니다.`}
                    </Message>
                  ) : (
                    <PostingsGrid>
                      {g.items.map((item) => {
                        const left = daysLeft(item.endDate, now);
                        const closed = g.key === 'closed';
                        const categoryLabels = splitCategories(item.category);
                        return (
                          <CardBox key={item.id} href={`/postings/${item.id}`}>
                            <CardThumb closed={closed}>
                              {(item.thumbnailUrl ?? item.posterUrl) && (
                                <PosterImg
                                  src={item.thumbnailUrl ?? item.posterUrl ?? ''}
                                  alt=""
                                  loading="lazy"
                                />
                              )}
                              {closed && <CardClosedLabel>마감된 공고입니다.</CardClosedLabel>}
                            </CardThumb>
                            <CardBody>
                              <CardTitle>{item.title}</CardTitle>
                              <CardMeta>
                                <CategoryTags aria-label="분야">
                                  {categoryLabels.map((category) => (
                                    <CategoryTag key={category}>{category}</CategoryTag>
                                  ))}
                                  {categoryLabels.length === 0 && <CategoryTag>미분류</CategoryTag>}
                                </CategoryTags>
                                {g.key === 'open' && (
                                  <Dday>{left === 0 ? 'D-DAY' : `D-${left}`}</Dday>
                                )}
                              </CardMeta>
                              <CardBottom>
                                <span>조회 {(item.viewCount ?? 0).toLocaleString()}</span>
                                <span>신청 {(item.applicationCount ?? 0).toLocaleString()}</span>
                              </CardBottom>
                            </CardBody>
                          </CardBox>
                        );
                      })}
                    </PostingsGrid>
                  )}
                </PostingGroup>
              ),
            )}
            <div ref={listEndRef} />
            {isFetchingNextPage && <Message role="status">공고를 더 불러오는 중입니다.</Message>}
            {isFetchNextPageError && !isFetchingNextPage && (
              <Message role="alert">
                공고를 더 불러오지 못했습니다.{' '}
                <RetryButton type="button" onClick={() => void fetchNextPage()}>
                  다시 시도
                </RetryButton>
              </Message>
            )}
          </section>
        </>
      )}
    </BizContent>
  );
}

type GroupFilter = 'all' | 'open' | 'upcoming' | 'closed';
const GROUP_FILTERS: { value: GroupFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'open', label: '운영중' },
  { value: 'upcoming', label: '오픈 예정' },
  { value: 'closed', label: '마감' },
];

const Message = styled.p({ color: c.gray500, padding: '48px 0', textAlign: 'center' });
const EmptyState = styled.section({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  width: '100%',
  paddingTop: 96,
  gap: 152,
  '& > p': { margin: 0, padding: 0 },
  [mobile]: { paddingTop: 48, gap: 48 },
});
const HeaderActions = styled.span({ display: 'flex', gap: 8, alignItems: 'center' });
const EmptyActions = styled.div({ display: 'flex', gap: 8, justifyContent: 'center' });
const HeaderRow = styled.div({
  [mobile]: { flexDirection: 'column' },
  display: 'flex',
  gap: 24,
  alignItems: 'stretch',
  width: '100%',
});
const RetryButton = styled.button({
  border: 0,
  background: 'none',
  color: c.primary,
  cursor: 'pointer',
  font: 'inherit',
});
// 포스터는 제목이 위쪽에 있는 경우가 많아 가운데가 아니라 위를 기준으로 자른다.
const PosterImg = styled.img({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  objectPosition: 'top',
});

const Cover = styled.img({ display: 'block', width: '100%', height: 'auto' });
const Thumb = styled.div({
  width: 'min(40%,316px)',
  minHeight: 221,
  display: 'grid',
  placeItems: 'center',
  alignSelf: 'flex-start',
  overflow: 'hidden',
  borderRadius: BIZ_RADIUS,
  background: c.gray100,
  fontSize: mobileFontSize(56),
  fontWeight: 700,
  color: c.white,
  [mobile]: { width: '100%', minHeight: 160 },
});
const HeaderInfo = styled.div({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  overflowWrap: 'anywhere',
});
const PostingTitle = styled.h2({ margin: 0, fontSize: mobileFontSize(22), color: c.gray900 });
const PostingOrg = styled.span({ ...textStyle.body, color: c.gray700 });
const Facts = styled.dl({
  display: 'grid',
  gap: 8,
  margin: 'auto 0 0',
  ...textStyle.bodySmall,
  '>div': { display: 'flex', alignItems: 'flex-start', gap: 9, minWidth: 0 },
  dt: { fontWeight: 600, color: c.gray900, flexShrink: 0 },
  dd: { margin: 0, color: c.gray700, minWidth: 0 },
  a: { color: c.primary, textDecoration: 'underline' },
});
const ActionRow = styled.div({ display: 'flex', gap: 9, width: '100%' });
const EditLink = styled(BizLink)({
  flex: 1,
  height: 37,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 6,
  background: c.white,
  color: c.gray900,
  ...textStyle.overline,
});
const ViewLink = styled.a({
  flex: 1,
  height: 37,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: 0,
  borderRadius: 6,
  background: c.primary,
  color: c.white,
  ...textStyle.subtitle,
});

const PostingGroup = styled.section({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  marginBottom: 40,
});
// 로딩 중 공고 카드(PostingsGrid·CardBox)와 같은 치수의 스켈레톤 그리드.
const PostingsSkeletonGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
  gap: 16,
});
const PostingSkeletonCard = styled.div({
  borderRadius: 12,
  overflow: 'hidden',
  background: c.gray100,
  '.thumb': { height: 189, borderRadius: 0 },
  '.body': { display: 'flex', flexDirection: 'column', gap: 8, padding: 14 },
  '.title': { width: '62%', height: 18 },
  '.meta': { width: '38%' },
});
const GroupTitle = styled.h3({ margin: 0, ...textStyle.h3_2, color: c.gray900 });
const GroupCount = styled.span({ color: c.primary });
// 고정 폭 카드는 1100px 안에서 오른쪽에 한 칸이 비었다 — 폭을 나눠 채우는 그리드로 둔다.
const PostingsGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
  gap: 16,
});
const CardBox = styled(BizLink)({
  minWidth: 0,
  borderRadius: BIZ_RADIUS,
  overflow: 'hidden',
  background: c.gray100,
  display: 'block',
});
const CardThumb = styled.div<{ closed?: boolean }>(({ closed }) => ({
  position: 'relative',
  overflow: 'hidden',
  height: 189,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: c.gray100,
  ...(closed
    ? {
        '&::after': {
          content: '""',
          position: 'absolute',
          inset: 0,
          background: c.overlayBlack,
        },
      }
    : {}),
}));
const CardClosedLabel = styled.span({
  position: 'relative',
  zIndex: 1,
  ...textStyle.h3_2,
  color: c.white,
});
const CardBody = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: 14,
  background: c.gray100,
});
const CardTitle = styled.p({
  margin: 0,
  ...textStyle.h3_2,
  color: c.gray900,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
const CardMeta = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
});
const CategoryTag = styled.span({
  background: c.gray200,
  color: c.gray700,
  borderRadius: 4,
  padding: '3px 8px',
  ...textStyle.finePrint,
});
const CategoryTags = styled.div({ display: 'flex', flexWrap: 'wrap', gap: 6, minWidth: 0 });
const Dday = styled.span({ color: c.primary, ...textStyle.overline });
const CardBottom = styled.div({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  ...textStyle.metaText,
  color: c.gray700,
});

const Picker = styled.div({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  marginBottom: 20,
  ...textStyle.h3_2,
});
