'use client';

import { useState, useEffect, useSyncExternalStore } from 'react';
import { generated } from '@semochal/api-client';
import { Shimmer, SkeletonStatus } from '@/components/common/Skeleton';
import styled from '@emotion/styled';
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
import { HeartIcon } from '@/components/common/Primitives';
import { apiErrorMessage } from '@/lib/api-error';
import { contestFacts } from '@/components/contests/contestFacts';
import { splitCategories } from '@/lib/categories';

const formatDate = (iso: string) => iso.slice(0, 10).replaceAll('-', '.');
const subscribeNoop = () => () => {};
const daysLeft = (endDate: string, now: number) =>
  Math.ceil((new Date(endDate).getTime() - now) / 86_400_000);

export function BizPostingsPage() {
  const hrefOf = useBizHref();
  const challengesQuery = generated.useListMyChallenges();
  const page = challengesQuery.data?.status === 200 ? challengesQuery.data.data : undefined;
  // 서버와 첫 클라이언트 렌더에서는 시각에 따라 달라지는 분류를 보류한다.
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const items = mounted ? (page?.items ?? []) : [];
  const loading = !mounted || challengesQuery.isPending;
  const error = challengesQuery.isError
    ? apiErrorMessage(
        challengesQuery.error,
        '공고를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.',
      )
    : null;
  const [selectedId, setSelectedId] = useState('');
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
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
              <select
                aria-label="통계 공고 선택"
                value={selected.id}
                onChange={(event) => setSelectedId(event.target.value)}
              >
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {formatDate(item.startDate)}
                  </option>
                ))}
              </select>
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
            {groups.map((g) =>
              g.items.length === 0 && g.key !== 'open' ? null : (
                <PostingGroup key={g.key} aria-label={g.label}>
                  <GroupTitle>
                    {g.label} <GroupCount>{g.items.length}</GroupCount>
                  </GroupTitle>
                  {g.items.length === 0 ? (
                    <Message>{g.label} 공고가 없습니다.</Message>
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
                                <PosterImg src={item.thumbnailUrl ?? item.posterUrl ?? ''} alt="" />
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
                                <HeartIcon filled={false} size={16} />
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
          </section>
        </>
      )}
    </BizContent>
  );
}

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
const PosterImg = styled.img({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
});

const Cover = styled.img({ display: 'block', width: '100%', height: 'auto' });
const Thumb = styled.div({
  width: 'min(40%,316px)',
  minHeight: 221,
  display: 'grid',
  placeItems: 'center',
  alignSelf: 'flex-start',
  overflow: 'hidden',
  borderRadius: 18,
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
const PostingsSkeletonGrid = styled.div({ display: 'flex', gap: 16, flexWrap: 'wrap' });
const PostingSkeletonCard = styled.div({
  width: 416,
  flexShrink: 0,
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
const PostingsGrid = styled.div({ display: 'flex', gap: 16, flexWrap: 'wrap' });
const CardBox = styled(BizLink)({
  width: 416,
  flexShrink: 0,
  borderRadius: 12,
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
const CardTitle = styled.p({ margin: 0, ...textStyle.h3_2, color: c.gray900 });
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
  justifyContent: 'space-between',
});

const Picker = styled.label({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  marginBottom: 20,
  ...textStyle.h3_2,
  select: {
    maxWidth: '100%',
    width: 340,
    padding: 10,
    fontSize: mobileFontSize(14),
    border: '1px solid ' + c.gray200,
    borderRadius: 10,
    color: c.gray900,
    background: c.white,
  },
});
