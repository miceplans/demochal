'use client';
import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { UserShell } from '@/components/common/UserShell';
import { Shimmer, SkeletonStatus } from '@/components/common/Skeleton';
import { SectionHeader, DesktopOnly, MobileOnly } from '@/components/common/Primitives';
import { SmallCardRail } from '@/components/contests/FeaturedContestShowcase';
import { ResponsiveContestCard } from '@/components/contests/ResponsiveContestCard';
import { challengeToContest } from '@/components/contests/challenge-to-contest';
import { TeamCard } from '@/components/teams/TeamCard';
import { AdCarousel, type AdCarouselItem } from '@/components/ads/AdCarousel';
import { CategoryIconNav } from '@/components/categories/CategoryIconNav';
import {
  HOME_GALLERY_AD_VISIBLE,
  fallbackAds,
  fillWithFallback,
} from '@/components/ads/fallback-ads';
import { toTeamCard } from '@/components/teams/team-model';
import { mobile, colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { generated } from '@semochal/api-client';
import { ScrollRail } from '@/components/ui/ScrollRail';
import { useAuth } from '@/features/auth/AuthProvider';
import { HomePopularEvents } from './HomePopularEvents';
import { BOOTCAMP_QUERY, DESKTOP_GRID_COUNT, HOME_CHALLENGE_LISTS } from './home-queries';

// 홈 '마감임박' 섹션 노출 기준(일).
const DEADLINE_SOON_DAYS = 7;
// 모바일 추천·마감임박 카드 수(데스크톱 DESKTOP_GRID_COUNT 중 앞 4장).
const MOBILE_GRID_COUNT = 4;
// 가장 인기많은 공모전: 데스크톱에서 한 번에 5개씩 노출한다.
const POPULAR_PAGE_SIZE = 5;

const noopSubscribe = () => () => {};
const getAdPreviewPriceSnapshot = () => new URLSearchParams(window.location.search).get('adPrice');
const getAdPreviewPriceServerSnapshot = () => null;

// 게재 중인 광고가 없거나 조회에 실패하면 fallbackAds(공유 모듈) 기본 광고 세트를 보여준다(전역 에러 토스트도 띄우지 않음).
const publicAdsQuery = { query: { meta: { silentError: true } } };

function toAdItems(
  response: Awaited<ReturnType<typeof generated.listPublicAds>> | undefined,
): AdCarouselItem[] | undefined {
  if (response?.status !== 200 || response.data.length === 0) return undefined;
  return response.data.map((ad) => ({
    src: ad.imageUrl,
    alt: ad.title,
    adId: ad.id,
    // 랜딩은 광고주 입력값이라 http(s)만 링크로 쓴다(javascript: 등 차단).
    href: ad.landingUrl && /^https?:\/\//i.test(ad.landingUrl) ? ad.landingUrl : undefined,
  }));
}

function MoreIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M5 3.5 8.5 7 5 10.5"
        stroke={c.gray500}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// 부트캠프 섹션 더보기: 같은 검색어가 걸린 공모전 찾기 페이지.
const BOOTCAMP_HREF = `/explore?q=${encodeURIComponent(BOOTCAMP_QUERY)}`;

export function HomePage({ renderedAt }: { renderedAt?: number } = {}) {
  // D-day 계산 기준 시각은 마운트 시 한 번만 잡는다(렌더 중 Date.now() 호출 금지).
  // 서버 렌더(캐시된 HTML 포함) 시각을 받으면 그 값을 써서 하이드레이션 결과를 서버 HTML과 맞춘다.
  const [now] = useState(() => renderedAt ?? Date.now());
  const { data: heroAdList } = generated.useListPublicAds({ placement: 'hero' }, publicAdsQuery);
  const { data: galleryAdList } = generated.useListPublicAds(
    { placement: 'gallery' },
    { query: { ...publicAdsQuery.query, enabled: HOME_GALLERY_AD_VISIBLE } },
  );
  const liveHeroAds = toAdItems(heroAdList);
  const liveGalleryAds = toAdItems(galleryAdList);
  const adPriceParam = useSyncExternalStore(
    noopSubscribe,
    getAdPreviewPriceSnapshot,
    getAdPreviewPriceServerSnapshot,
  );
  // 쿼리 파라미터 조작(?adPrice=abc → NaN)으로 페이지 전체 잠금이 걸리지 않게 유효한 숫자만 받는다.
  const parsedAdPreviewPrice = adPriceParam ? Number(adPriceParam) : null;
  const adPreviewPrice =
    parsedAdPreviewPrice !== null && Number.isFinite(parsedAdPreviewPrice)
      ? parsedAdPreviewPrice
      : null;
  const { user: authUser } = useAuth();
  const isLoggedIn = authUser !== undefined;
  const userName = authUser?.name;
  const { data: teamList, isPending: teamsPending } = generated.useListTeams();
  // Figma sec3grid: 팀 카드 5장(오른쪽 끝은 잘려 보이며 레일로 스크롤).
  const liveTeams = (teamList?.data ?? []).slice(0, 5).map(toTeamCard);
  // 추천은 인증 기반 엔드포인트라 비로그인이면 요청하지 않는다.
  const { data: recommended, isError: recommendedError } = generated.useListRecommendedChallenges(
    { limit: DESKTOP_GRID_COUNT },
    { query: { enabled: isLoggedIn } },
  );
  const liveRecommendationContests = (recommended?.data.items ?? []).map((challenge) =>
    challengeToContest(challenge, now),
  );
  // 비로그인(추천 API는 인증 필요)이거나 추천 결과가 비면 인기순 8개로 채워 섹션을 항상 노출한다(Figma 1-홈).
  // 인증 상태(에러↔재조회 pending)에 따라 카드를 붙였다 뗐다 하면 카드의 인증 조회가 재시작되며 루프가 생기므로,
  // 대체 목록은 항상 받아두고 '로그인 사용자의 추천을 기다리는 중'일 때만 숨긴다.
  const {
    data: recommendationFallbackList,
    isPending: recommendationFallbackPending,
    isError: recommendationFallbackError,
  } = generated.useListChallenges(HOME_CHALLENGE_LISTS.recommendationFallback);
  const waitingForRecommendations = isLoggedIn && recommended === undefined;
  const recommendationFallbackContests = waitingForRecommendations
    ? []
    : (recommendationFallbackList?.data.items ?? []).map((challenge) =>
        challengeToContest(challenge, now),
      );
  // 마감 임박순 8개(데스크톱 4열 2줄) — 마감일이 없는 챌린지는 D-day를 표시할 수 없어 제외한다.
  const { data: deadlineList, isPending: deadlinePending } = generated.useListChallenges(
    HOME_CHALLENGE_LISTS.deadline,
  );
  const liveDeadlineContests = (deadlineList?.data.items ?? [])
    .filter((challenge) => Boolean(challenge.endDate))
    .slice(0, DESKTOP_GRID_COUNT)
    .map((challenge) => challengeToContest(challenge, now));
  // 가장 인기많은 공모전: 인기순 12개를 받아 데스크톱에서는 5개씩 페이지로 나눠 보여준다.
  const { data: popularList, isPending: popularPending } = generated.useListChallenges(
    HOME_CHALLENGE_LISTS.popular,
  );
  const popularContests = (popularList?.data.items ?? []).map((challenge) =>
    challengeToContest(challenge, now),
  );
  const [popularPage, setPopularPage] = useState(0);
  const popularPageCount = Math.ceil(popularContests.length / POPULAR_PAGE_SIZE);
  const safePopularPage = Math.min(popularPage, Math.max(0, popularPageCount - 1));
  const pagedPopularContests = popularContests.slice(
    safePopularPage * POPULAR_PAGE_SIZE,
    (safePopularPage + 1) * POPULAR_PAGE_SIZE,
  );
  // 부트캠프 전용 분야가 없어 제목/분야 검색(q)으로 모은다. 결과가 없으면 섹션을 숨긴다.
  const { data: bootcampList, isPending: bootcampPending } = generated.useListChallenges(
    HOME_CHALLENGE_LISTS.bootcamp,
  );
  const bootcampContests = (bootcampList?.data.items ?? []).map((challenge) =>
    challengeToContest(challenge, now),
  );
  // 하단 가로형 목록: 최신 등록순 5개.
  const { data: latestList, isPending: latestPending } = generated.useListChallenges(
    HOME_CHALLENGE_LISTS.latest,
  );
  const latestContests = (latestList?.data.items ?? []).map((challenge) =>
    challengeToContest(challenge, now),
  );
  // API가 비어있거나 실패하면 목업 없이 빈 상태로 둔다. 사용자 화면에는 실 데이터만 노출한다.
  const recommendationContests =
    liveRecommendationContests.length > 0
      ? liveRecommendationContests
      : recommendationFallbackContests;
  const deadlineContests = liveDeadlineContests;
  const teams = liveTeams;
  // 로딩 중에는 빈 화면 대신 섹션 형태의 스켈레톤을 보여준다. 에러 시에는 기존처럼 섹션을 숨긴다.
  // 추천은 비로그인 대체 목록·로그인 추천 대기 분기가 있어 카드 부재 + 조회 미완료를 함께 본다.
  const recommendationPending =
    recommendationContests.length === 0 &&
    !recommendedError &&
    !recommendationFallbackError &&
    (waitingForRecommendations || recommendationFallbackPending);

  return (
    <PreviewLock locked={adPreviewPrice !== null}>
      <UserShell>
        <Home>
          <HeroSlot>
            <AdCarousel
              // 기본 광고 → DB 광고로 바뀌면 슬라이드 수가 달라지므로 캐러셀 위치를 새로 시작한다.
              key={liveHeroAds ? 'hero-live' : 'hero-default'}
              ariaLabel="홈 상단 광고"
              items={fillWithFallback(liveHeroAds, fallbackAds.hero)}
              variant="hero"
              priceOverlay={
                adPreviewPrice
                  ? { label: '하루 광고비', value: `${adPreviewPrice.toLocaleString()}원` }
                  : undefined
              }
            />
            <CategorySlot>
              <CategoryIconNav />
            </CategorySlot>
          </HeroSlot>
          <Sections>
            {recommendationContests.length > 0 ? (
              <section id="ai-recommend">
                <SectionHeader
                  title={userName ? `${userName}님에게 맞는 AI 추천` : '회원님에게 맞는 AI 추천'}
                  action={<More href="/explore">더보기 →</More>}
                />
                <div style={{ height: 16 }} />
                <Rail>
                  {recommendationContests.slice(0, DESKTOP_GRID_COUNT).map((contest, index) => (
                    <ResponsiveContestCard
                      key={contest.id}
                      contest={contest}
                      desktopOnly={index >= MOBILE_GRID_COUNT}
                    />
                  ))}
                </Rail>
              </section>
            ) : recommendationPending ? (
              <section id="ai-recommend">
                <SectionHeader
                  title={userName ? `${userName}님에게 맞는 AI 추천` : '회원님에게 맞는 AI 추천'}
                  action={<More href="/explore">더보기 →</More>}
                />
                <div style={{ height: 16 }} />
                <SkeletonStatus role="status" aria-label="추천 공모전을 불러오는 중입니다">
                  <Rail aria-hidden="true">
                    {Array.from({ length: DESKTOP_GRID_COUNT }, (_, index) => (
                      <ContestPosterSkeleton
                        key={index}
                        hideOnMobile={index >= MOBILE_GRID_COUNT}
                      />
                    ))}
                  </Rail>
                </SkeletonStatus>
              </section>
            ) : null}
            {deadlineContests.length > 0 ? (
              <section>
                {/* 데스크톱/모바일 문구만 다르므로 h2는 하나로 두고 문구만 화면별로 바꾼다(제목 중복 방지). */}
                <SectionHeader
                  title={
                    <>
                      <DesktopOnly as="span">{`마감임박 D-${DEADLINE_SOON_DAYS}`}</DesktopOnly>
                      <MobileOnly as="span">마감임박! 지금 해야하는 챌린지</MobileOnly>
                    </>
                  }
                  action={<More href="/explore">더보기 →</More>}
                />
                <div style={{ height: 16 }} />
                <DeadlineRail>
                  {deadlineContests.map((contest, index) => (
                    <ResponsiveContestCard
                      key={contest.id}
                      contest={contest}
                      mobileVariant="horizontal"
                      desktopOnly={index >= MOBILE_GRID_COUNT}
                    />
                  ))}
                </DeadlineRail>
              </section>
            ) : deadlinePending ? (
              <section>
                <SectionHeader
                  title={
                    <>
                      <DesktopOnly as="span">{`마감임박 D-${DEADLINE_SOON_DAYS}`}</DesktopOnly>
                      <MobileOnly as="span">마감임박! 지금 해야하는 챌린지</MobileOnly>
                    </>
                  }
                  action={<More href="/explore">더보기 →</More>}
                />
                <div style={{ height: 16 }} />
                <SkeletonStatus role="status" aria-label="마감임박 공모전을 불러오는 중입니다">
                  <DesktopOnly>
                    <Rail aria-hidden="true">
                      {Array.from({ length: DESKTOP_GRID_COUNT }, (_, index) => (
                        <ContestPosterSkeleton key={index} />
                      ))}
                    </Rail>
                  </DesktopOnly>
                  <MobileOnly>
                    <SkeletonStack aria-hidden="true">
                      {Array.from({ length: MOBILE_GRID_COUNT }, (_, index) => (
                        <ContestRowSkeleton key={index} />
                      ))}
                    </SkeletonStack>
                  </MobileOnly>
                </SkeletonStatus>
              </section>
            ) : null}
            {teams.length > 0 ? (
              <section>
                <div style={{ marginBottom: 16 }}>
                  <SectionHeader
                    title="팀원모집중"
                    action={
                      <More href="/teams">
                        더보기
                        <MoreIcon />
                      </More>
                    }
                  />
                </div>
                <DesktopOnly>
                  <ScrollRail as={TeamRail}>
                    {teams.map((team) => (
                      <TeamCard key={team.id} team={team} variant="thumbnail" />
                    ))}
                  </ScrollRail>
                </DesktopOnly>
                <MobileOnly>
                  <ScrollRail as={TeamRail}>
                    {teams.slice(0, 3).map((team) => (
                      <TeamCard key={team.id} team={team} />
                    ))}
                  </ScrollRail>
                </MobileOnly>
              </section>
            ) : teamsPending ? (
              <section>
                <div style={{ marginBottom: 16 }}>
                  <SectionHeader
                    title="팀원모집중"
                    action={
                      <More href="/teams">
                        더보기
                        <MoreIcon />
                      </More>
                    }
                  />
                </div>
                <SkeletonStatus role="status" aria-label="모집 중인 팀을 불러오는 중입니다">
                  <DesktopOnly>
                    <TeamRail aria-hidden="true">
                      {Array.from({ length: 5 }, (_, index) => (
                        <TeamThumbSkeleton key={index} />
                      ))}
                    </TeamRail>
                  </DesktopOnly>
                  <MobileOnly>
                    <TeamRail aria-hidden="true">
                      {Array.from({ length: 3 }, (_, index) => (
                        <TeamDefaultSkeleton key={index} />
                      ))}
                    </TeamRail>
                  </MobileOnly>
                </SkeletonStatus>
              </section>
            ) : null}
          </Sections>
          {HOME_GALLERY_AD_VISIBLE && (
            <AdCarousel
              key={liveGalleryAds ? 'gallery-live' : 'gallery-default'}
              ariaLabel="홈 중간 광고"
              items={fillWithFallback(liveGalleryAds, fallbackAds.gallery)}
              variant="gallery"
              interval={4000}
            />
          )}
          <Sections last>
            {popularContests.length > 0 ? (
              <section aria-labelledby="home-popular-title">
                <SectionHeader
                  title={<span id="home-popular-title">가장 인기많은 공모전</span>}
                  action={
                    popularPageCount > 1 ? (
                      <DesktopOnly>
                        <PopularPager>
                          <button
                            type="button"
                            aria-label="이전 인기 공모전"
                            disabled={safePopularPage === 0}
                            onClick={() => setPopularPage((page) => Math.max(0, page - 1))}
                          >
                            ‹
                          </button>
                          <span aria-live="polite">
                            {safePopularPage + 1} / {popularPageCount}
                          </span>
                          <button
                            type="button"
                            aria-label="다음 인기 공모전"
                            disabled={safePopularPage >= popularPageCount - 1}
                            onClick={() =>
                              setPopularPage((page) => Math.min(popularPageCount - 1, page + 1))
                            }
                          >
                            ›
                          </button>
                        </PopularPager>
                      </DesktopOnly>
                    ) : undefined
                  }
                />
                <div style={{ height: 16 }} />
                <DesktopOnly>
                  <PopularGrid>
                    {pagedPopularContests.map((contest) => (
                      <ResponsiveContestCard key={contest.id} contest={contest} />
                    ))}
                  </PopularGrid>
                </DesktopOnly>
                <MobileOnly>
                  <ScrollRail as={PopularRail}>
                    {popularContests.map((contest) => (
                      <ResponsiveContestCard key={contest.id} contest={contest} />
                    ))}
                  </ScrollRail>
                </MobileOnly>
              </section>
            ) : popularPending ? (
              <section>
                <SectionHeader title="가장 인기많은 공모전" />
                <div style={{ height: 16 }} />
                <SkeletonStatus role="status" aria-label="인기 공모전을 불러오는 중입니다">
                  <DesktopOnly>
                    <PopularGrid aria-hidden="true">
                      {Array.from({ length: 5 }, (_, index) => (
                        <ContestPosterSkeleton key={index} />
                      ))}
                    </PopularGrid>
                  </DesktopOnly>
                  <MobileOnly>
                    <PopularRail aria-hidden="true">
                      {Array.from({ length: 5 }, (_, index) => (
                        <ContestPosterSkeleton key={index} />
                      ))}
                    </PopularRail>
                  </MobileOnly>
                </SkeletonStatus>
              </section>
            ) : null}
            <HomePopularEvents
              now={now}
              renderSkeleton={(count) =>
                Array.from({ length: count }, (_, index) => <ContestPosterSkeleton key={index} />)
              }
            />
            {bootcampContests.length > 0 ? (
              <Bootcamp aria-labelledby="home-bootcamp-title">
                <BootcampHeader>
                  <BootcampHeading id="home-bootcamp-title">
                    취준생에게 딱 맞는 부트 캠프!
                  </BootcampHeading>
                  <BootcampMore href={BOOTCAMP_HREF}>더보기 →</BootcampMore>
                </BootcampHeader>
                <RailSlot>
                  <ScrollRail as={BootcampRail}>
                    {bootcampContests.map((contest) => (
                      <ResponsiveContestCard key={contest.id} contest={contest} />
                    ))}
                  </ScrollRail>
                </RailSlot>
              </Bootcamp>
            ) : bootcampPending ? (
              <Bootcamp aria-labelledby="home-bootcamp-title">
                <BootcampHeader>
                  <BootcampHeading id="home-bootcamp-title">
                    취준생에게 딱 맞는 부트 캠프!
                  </BootcampHeading>
                  <BootcampMore href={BOOTCAMP_HREF}>더보기 →</BootcampMore>
                </BootcampHeader>
                <RailSlot>
                  <SkeletonStatus role="status" aria-label="부트캠프 공모전을 불러오는 중입니다">
                    <BootcampRail aria-hidden="true">
                      {Array.from({ length: 5 }, (_, index) => (
                        <ContestPosterSkeleton key={index} />
                      ))}
                    </BootcampRail>
                  </SkeletonStatus>
                </RailSlot>
              </Bootcamp>
            ) : null}
            {latestContests.length > 0 ? (
              <LatestList aria-label="최신 공모전">
                {latestContests.map((contest) => (
                  <ResponsiveContestCard
                    key={contest.id}
                    contest={contest}
                    desktop="row"
                    mobileVariant="horizontal"
                  />
                ))}
              </LatestList>
            ) : latestPending ? (
              <SkeletonStatus role="status" aria-label="최신 공모전을 불러오는 중입니다">
                <LatestList aria-hidden="true">
                  {Array.from({ length: 5 }, (_, index) => (
                    <ContestRowSkeleton key={index} />
                  ))}
                </LatestList>
              </SkeletonStatus>
            ) : null}
          </Sections>
        </Home>
      </UserShell>
    </PreviewLock>
  );
}

// 상단 광고와 첫 섹션이 붙지 않도록 데스크톱에서 섹션 간격(60px)과 동일하게 띄운다.
const Home = styled.div({
  padding: '60px 0',
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
  gap: 60,
  [mobile]: { padding: 0, display: 'block' },
});
// Figma Frame 534: 상단 광고 줄 높이 250(광고 193) — 광고 아래 57px을 더 비운 뒤 섹션 간격 60이 이어진다.
const HeroSlot = styled.div({ paddingBottom: 250 - 193, [mobile]: { paddingBottom: 0 } });
// 광고 바로 아래 카테고리 아이콘 줄.
const CategorySlot = styled.div({ marginTop: 40, [mobile]: { margin: '20px 0 28px' } });
const PreviewLock = styled('div', { shouldForwardProp: (prop) => prop !== 'locked' })<{
  locked: boolean;
}>(({ locked }) => (locked ? { pointerEvents: 'none' } : undefined));
const Sections = styled.div<{ last?: boolean }>(({ last }) => ({
  // Home이 flex 컬럼이라 margin auto만으로는 폭이 내용물 크기로 줄어든다.
  width: '100%',
  maxWidth: 1200,
  margin: '0 auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 60,
  [mobile]: { gap: 32, padding: last ? '0 16px 32px' : '0 16px' },
}));
// Figma Frame 97: 298px 카드 4장(간격 16, 총 1240) — 1200 컨테이너 오른쪽으로 40px 넘친다. 모바일 2열.
const Rail = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(4, 298px)',
  gap: 16,
  [mobile]: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 },
});
// 마감임박은 모바일에서 기존처럼 가로형 카드 한 줄씩 쌓는다.
const DeadlineRail = styled(Rail)({
  [mobile]: { gridTemplateColumns: 'minmax(0, 1fr)', gap: 14 },
});
// Figma sec3grid: 241px 팀 카드 가로 레일(간격 16).
const TeamRail = styled.div({
  display: 'flex',
  gap: 16,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '& > article': { flex: '0 0 241px' },
  [mobile]: { flexDirection: 'column', gap: 12, '& > article': { flex: 'none' } },
});
// 가장 인기많은 공모전: 데스크톱은 1200px 컨테이너에 5열(간격 16px)로 5개씩 보여준다.
const PopularGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
  gap: 16,
});
const PopularPager = styled.div({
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
// 모바일 가장 인기많은 공모전 가로 레일.
const PopularRail = styled.div({
  display: 'flex',
  gap: 16,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '& > *': { flex: '0 0 298px', minWidth: 0 },
  [mobile]: { gap: 8, '& > *': { flex: '0 0 160px' } },
});
// ScrollRail 래퍼가 flex 아이템이 되므로 남는 폭을 채우도록 감싼다.
const RailSlot = styled.div({ flex: 1, minWidth: 0, width: '100%' });
// Figma Frame 541: 가운데 정렬 제목(24) + 카드 5열(간격 12).
const Bootcamp = styled.section({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 20,
  [mobile]: { alignItems: 'stretch', gap: 16 },
});
const BootcampHeading = styled.h2({
  ...textStyle.display,
  color: c.gray900,
  margin: 0,
  textAlign: 'center',
  [mobile]: textStyle.mSectionHeading,
});
// 제목은 가운데 그대로 두고 더보기는 오른쪽 끝에 붙인다(모바일은 SectionHeader처럼 좌우 배치).
const BootcampHeader = styled.div({
  position: 'relative',
  width: '100%',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  [mobile]: { justifyContent: 'space-between' },
});
const BootcampRail = SmallCardRail;
// Figma Frame 546: 가로형 카드 세로 목록(간격 20).
const LatestList = styled.section({
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
  [mobile]: { gap: 14 },
});
const More = styled(Link)({
  ...textStyle.secondaryText,
  color: c.gray500,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
});
const BootcampMore = styled(More)({
  position: 'absolute',
  right: 0,
  [mobile]: { position: 'static' },
});

// 로딩 중 섹션에 깔리는 스켈레톤 카드들. 실제 카드(ContestCard·TeamCard)의 데스크톱/모바일 형태와
// 치수를 맞춰 로딩→렌더 전환 때 레이아웃이 밀리지 않게 한다.
function ContestPosterSkeleton({ hideOnMobile = false }: { hideOnMobile?: boolean }) {
  return (
    <PosterSkeletonCard data-skeleton-card $hideOnMobile={hideOnMobile}>
      <Shimmer className="artwork" />
      <div className="body">
        <Shimmer className="title" />
        <Shimmer className="meta" />
      </div>
    </PosterSkeletonCard>
  );
}

function ContestRowSkeleton() {
  return (
    <RowSkeletonCard data-skeleton-card>
      <Shimmer className="thumb" />
      <div className="body">
        <Shimmer className="title" />
        <Shimmer className="meta" />
        <Shimmer className="actions" />
      </div>
    </RowSkeletonCard>
  );
}

function TeamThumbSkeleton() {
  return (
    <TeamThumbSkeletonCard data-skeleton-card>
      <Shimmer className="art" />
      <div className="body">
        <Shimmer className="name" />
        <div className="roles">
          <Shimmer />
          <Shimmer />
        </div>
        <div className="bottom">
          <Shimmer className="members" />
          <Shimmer className="apply" />
        </div>
      </div>
    </TeamThumbSkeletonCard>
  );
}

function TeamDefaultSkeleton() {
  return (
    <TeamDefaultSkeletonCard data-skeleton-card>
      <Shimmer className="challenge" />
      <Shimmer className="name" />
      <div className="bottom">
        <div className="roles">
          <Shimmer />
          <Shimmer />
        </div>
        <Shimmer className="apply" />
      </div>
    </TeamDefaultSkeletonCard>
  );
}

// 홈 포스터 카드(ContestCard poster 298:416) 스켈레톤. 모바일에서는 simple 카드처럼 정사각형 이미지+본문.
const PosterSkeletonCard = styled.div<{ $hideOnMobile?: boolean }>(({ $hideOnMobile }) => ({
  aspectRatio: '298 / 416',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 12,
  background: c.white,
  overflow: 'hidden',
  '.artwork': { flex: 1, minHeight: 0, borderRadius: 0 },
  '.body': { display: 'flex', flexDirection: 'column', gap: 8, padding: 14 },
  '.title': { width: '76%', height: 16 },
  '.meta': { width: '48%' },
  [mobile]: {
    aspectRatio: 'auto',
    border: `0.5px solid ${c.gray200}`,
    '.artwork': { flex: 'none', aspectRatio: '416 / 415' },
  },
  ...($hideOnMobile ? { [mobile]: { display: 'none' } } : {}),
}));

// 홈 가로형 카드(ContestCard list 105px / 모바일 horizontal 100px 썸네일) 스켈레톤.
const RowSkeletonCard = styled.div({
  display: 'flex',
  alignItems: 'stretch',
  height: 105,
  padding: 14,
  borderRadius: 12,
  background: c.white,
  minWidth: 0,
  '.thumb': { flex: '0 0 141px', height: 'auto', borderRadius: 8 },
  '.body': {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 8,
    padding: '0 14px',
  },
  '.title': { width: '52%', height: 16 },
  '.meta': { width: '32%' },
  '.actions': { width: '24%' },
  [mobile]: {
    height: 'auto',
    padding: 10,
    borderRadius: 6,
    '.thumb': { flex: '0 0 100px', height: 100 },
  },
});

// 홈 팀 썸네일 카드(TeamCard thumbnail, 사진 298:315 + 본문) 스켈레톤.
const TeamThumbSkeletonCard = styled.article({
  minWidth: 0,
  borderRadius: 12,
  border: `0.5px solid ${c.gray200}`,
  background: c.white,
  overflow: 'hidden',
  '.art': { aspectRatio: '298 / 315', height: 'auto', borderRadius: 0 },
  '.body': { display: 'flex', flexDirection: 'column', gap: 10, padding: 16 },
  '.name': { width: '58%', height: 16 },
  '.roles': { display: 'flex', gap: 6 },
  '.roles > div': { width: 52, height: 21, borderRadius: 4 },
  '.bottom': { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  '.members': { width: '40%' },
  '.apply': { width: 64, height: 24, borderRadius: 8 },
});

// 모바일 기본 팀 카드(TeamCard default는 모바일에서 사진을 숨기고 본문만 보인다) 스켈레톤.
const TeamDefaultSkeletonCard = styled.article({
  minWidth: 0,
  background: c.white,
  border: `0.5px solid ${c.gray100}`,
  borderRadius: 14,
  padding: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  '.challenge': { width: '44%' },
  '.name': { width: '68%', height: 16 },
  '.bottom': { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  '.roles': { display: 'flex', gap: 6 },
  '.roles > div': { width: 52, height: 21, borderRadius: 4 },
  '.apply': { width: 72, height: 25, borderRadius: 8 },
});

// 마감임박 모바일 가로형 카드 스택(DeadlineRail 모바일 간격 14와 동일).
const SkeletonStack = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
});
