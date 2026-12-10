'use client';

import { useState, type ReactNode } from 'react';
import { generated } from '@semochal/api-client';
import { Shimmer, SkeletonStatus } from '@/components/common/Skeleton';
import styled from '@emotion/styled';
import { siteHref } from '@/lib/biz';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { ExposureChart } from '@/components/biz/ExposureChart';
import {
  BizContent,
  BizLink,
  OutlineButton,
  PrimaryButton,
  SectionHeader,
  SectionTitle,
  StatBox,
  useBizHref,
} from '@/components/biz/BizShell';
import { Icon } from '@/components/common/Primitives';
import { apiErrorMessage } from '@/lib/api-error';
import { challengeEligibility } from '@/lib/challenge';
import { splitCategories } from '@/lib/categories';

// 데이터가 없을 때 블러 뒤에 깔아 두는 스켈레톤 범례 너비(실제 값처럼 읽히지 않게 수치는 두지 않는다).
const SKELETON_LEGEND_WIDTHS = [96, 72, 56];

const formatDate = (iso: string) => iso.slice(0, 10).replaceAll('-', '.');
const daysLeft = (endDate: string) =>
  Math.ceil((new Date(endDate).getTime() - Date.now()) / 86_400_000);

export function BizPostingsPage() {
  const hrefOf = useBizHref();
  const challengesQuery = generated.useListMyChallenges();
  const page = challengesQuery.data?.status === 200 ? challengesQuery.data.data : undefined;
  const items = page?.items ?? [];
  const loading = challengesQuery.isPending;
  const error = challengesQuery.isError
    ? apiErrorMessage(
        challengesQuery.error,
        '공고를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.',
      )
    : null;
  const latest = items[0];
  const [now] = useState(() => Date.now());
  const groups = [
    {
      key: 'open',
      label: '운영중인 공고',
      items: items.filter(
        (i) => new Date(i.startDate).getTime() <= now && daysLeft(i.endDate) >= 0,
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
      items: items.filter((i) => new Date(i.startDate).getTime() <= now && daysLeft(i.endDate) < 0),
    },
  ];
  const statsQuery = generated.useGetMyChallengeStats(latest?.id ?? '', {
    query: { enabled: !!latest },
  });
  const stats = statsQuery.data?.status === 200 ? statsQuery.data.data : undefined;
  const realDistribution = stats?.applicantDistribution ?? [];
  const distributionReady = realDistribution.length > 0;
  const primaryShare = distributionReady ? (realDistribution[0]?.value ?? 0) : 60;
  const monthlyExposure = stats?.monthlyExposure ?? [];
  const exposureReady =
    (stats?.exposure?.value ?? 0) > 0 || monthlyExposure.some((bar) => (bar.value ?? 0) > 0);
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
      {!loading && !error && !latest && (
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
      {latest && (
        <>
          <section aria-label="공고 성과 요약">
            <HeaderRow>
              <Thumb aria-hidden>
                {(latest.thumbnailUrl ?? latest.posterUrl) && (
                  <PosterImg src={latest.thumbnailUrl ?? latest.posterUrl ?? ''} alt="" />
                )}
              </Thumb>
              <HeaderInfo>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <PostingTitle>{latest.title}</PostingTitle>
                    <PostingOrg>{latest.organizer}</PostingOrg>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <Badge>
                      <BadgeLabel>자격 / 대상</BadgeLabel>
                      <BadgeValue>{challengeEligibility(latest)}</BadgeValue>
                    </Badge>
                    <Badge>
                      <BadgeLabel>접수기간</BadgeLabel>
                      <BadgeValue>
                        {formatDate(latest.startDate)} ~ {formatDate(latest.endDate)}
                      </BadgeValue>
                    </Badge>
                  </div>
                </div>
                <ActionRow>
                  <EditLink href={`/postings/${latest.id}`}>공고 수정</EditLink>
                  <ViewLink href={siteHref(`/contests/${latest.publicNo ?? latest.id}`)}>
                    자세히 보기
                  </ViewLink>
                </ActionRow>
              </HeaderInfo>
            </HeaderRow>
          </section>

          <StatsRow>
            <PieBox>
              <span style={textStyle.h3_2}>지원자 분포</span>
              <NotReady ready={distributionReady}>
                <PieRow>
                  <PieCircle pct={primaryShare} aria-hidden />
                  <Legend>
                    {distributionReady
                      ? realDistribution.map((d, i) => (
                          <LegendRow key={d.label}>
                            <Dot tone={i === 0 ? 'primary' : 'light'} aria-hidden />
                            {d.label}
                            <LegendValue>{d.value}%</LegendValue>
                          </LegendRow>
                        ))
                      : SKELETON_LEGEND_WIDTHS.map((width, i) => (
                          <LegendRow key={width}>
                            <Dot tone={i === 0 ? 'primary' : 'light'} aria-hidden />
                            <SkeletonBar style={{ width }} />
                          </LegendRow>
                        ))}
                  </Legend>
                </PieRow>
              </NotReady>
            </PieBox>
            <ExposureBox>
              <span style={{ fontSize: mobileFontSize(13), color: c.gray700 }}>공고 노출수</span>
              <NotReady ready={exposureReady}>
                <strong style={{ fontSize: mobileFontSize(22), color: c.gray900 }}>
                  {(stats?.exposure?.value ?? 0).toLocaleString()} 조회수
                </strong>
                <ExposureChart bars={monthlyExposure} />
                <span style={{ ...textStyle.finePrint, color: c.green }}>
                  {(stats?.exposure?.deltaPercent ?? 0) >= 0 ? '+' : ''}
                  {stats?.exposure?.deltaPercent ?? 0}% 전주 대비
                </span>
              </NotReady>
            </ExposureBox>
          </StatsRow>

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
                        const left = daysLeft(item.endDate);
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
                                <Icon src="/assets/icons/scrap.webp" size={16} alt="북마크" />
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

/** 데이터가 아직 없으면 내용을 블러 처리하고 준비 중 안내를 덮는다 (공고 상세 관심 현황 잠금과 같은 방식). */
function NotReady({ ready, children }: { ready: boolean; children: ReactNode }) {
  if (ready) return <>{children}</>;
  return (
    <NotReadyWrap>
      <NotReadyContent aria-hidden="true">{children}</NotReadyContent>
      <NotReadyOverlay>아직 준비되지 않았습니다.</NotReadyOverlay>
    </NotReadyWrap>
  );
}

const NotReadyWrap = styled.div({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});
const NotReadyContent = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  filter: 'blur(6px)',
  userSelect: 'none',
  pointerEvents: 'none',
});
const NotReadyOverlay = styled.p({
  position: 'absolute',
  inset: 0,
  margin: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  textAlign: 'center',
  ...textStyle.body,
  fontWeight: 700,
  color: c.gray900,
  background: 'rgb(255 255 255 / 55%)',
});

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
const Thumb = styled.div({
  position: 'relative',
  overflow: 'hidden',
  flex: '1 0 0',
  minWidth: 0,
  minHeight: 354,
  borderRadius: 18,
  background: c.gray100,
});
const HeaderInfo = styled.div({
  flex: '1 0 0',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
  gap: 24,
  padding: '20px 0',
});
const PostingTitle = styled.strong({ fontSize: mobileFontSize(22), color: c.gray900 });
const PostingOrg = styled.span({ color: c.gray700, fontSize: mobileFontSize(15) });
const Badge = styled.div({ display: 'flex', gap: 9, ...textStyle.finePrint });
const BadgeLabel = styled.strong({ flexShrink: 0, color: c.gray900 });
const BadgeValue = styled.span({ color: c.gray700 });
const ActionRow = styled.div({ display: 'flex', gap: 9, width: '100%' });
const EditLink = styled(BizLink)({
  flex: 1,
  height: 37,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: `0.5px solid ${c.gray500}`,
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

const StatsRow = styled.div({ display: 'flex', gap: 24, alignItems: 'stretch', flexWrap: 'wrap' });
const PieBox = styled(StatBox)({ width: 386, flexShrink: 0, borderRadius: 20, gap: 20 });
const PieRow = styled.div({ display: 'flex', alignItems: 'center', gap: 32 });
const PieCircle = styled.div<{ pct: number }>(({ pct }) => ({
  width: 144,
  height: 144,
  borderRadius: '50%',
  flexShrink: 0,
  background: `conic-gradient(${c.primary} 0% ${pct}%, ${c.lightBlue} ${pct}% 100%)`,
}));
const Legend = styled.div({ display: 'flex', flexDirection: 'column', gap: 10 });
const LegendRow = styled.div({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  ...textStyle.bodySmall,
});
const Dot = styled.span<{ tone: 'primary' | 'light' }>(({ tone }) => ({
  width: 8,
  height: 8,
  borderRadius: '50%',
  flexShrink: 0,
  background: tone === 'primary' ? c.primary : c.lightBlue,
}));
const SkeletonBar = styled.span({ height: 10, borderRadius: 5, background: c.gray200 });
const LegendValue = styled.strong({ marginLeft: 'auto', color: c.primary, ...textStyle.h3 });

const ExposureBox = styled(StatBox)({ width: 297, flexShrink: 0, justifyContent: 'flex-start' });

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
