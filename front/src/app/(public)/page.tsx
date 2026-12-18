import { generated } from '@semochal/api-client';
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SITE_FEED_TYPES, SITE_KEYWORDS, SITE_OPEN_GRAPH, srOnlyStyle } from '@/lib/seo';
import { HomePage as UserHomePage } from '@/components/home/HomePage';
import { HOME_CHALLENGE_LISTS } from '@/components/home/home-queries';
import { prefetchServerQueries } from '@/lib/server-api';

export const metadata: Metadata = {
  keywords: SITE_KEYWORDS,
  alternates: { canonical: '/', types: SITE_FEED_TYPES },
  openGraph: { ...SITE_OPEN_GRAPH, url: '/' },
};

// 본문은 클라이언트에서 그려지므로, 크롤러가 서버 HTML에서 주제를 읽도록 시각적으로 숨긴 h1/설명을 둔다.

// 공모전 목록을 서버에서 채워 렌더한 HTML을 5분 단위로 재생성(ISR)한다 — 요청마다 API를 부르지 않는다.
// https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config/revalidate
export const revalidate = 300;

// 공모전 카드(상세 링크)가 서버 HTML에 담기도록 홈 목록 쿼리 캐시를 미리 채운다(크롤러용, 실패 시 클라이언트 조회).
// 캐시된 HTML의 D-day와 하이드레이션 결과가 어긋나지 않게 렌더 시각(renderedAt)을 함께 넘긴다.
async function loadHomeQueries() {
  const state = await prefetchServerQueries([
    ...Object.values(HOME_CHALLENGE_LISTS).map((params) => ({
      queryKey: generated.getListChallengesQueryKey(params),
      fetch: (signal: AbortSignal) => generated.listChallenges(params, { signal }),
    })),
    // AI 추천 맨 앞 광고: 늦게 도착해 첫 카드가 밀리지 않게 함께 채운다.
    {
      queryKey: generated.getListRecommendedAdsQueryKey(),
      fetch: (signal: AbortSignal) => generated.listRecommendedAds({ signal }),
    },
  ]);
  return { state, renderedAt: Date.now() };
}

export default async function HomePage() {
  const { state, renderedAt } = await loadHomeQueries();
  return (
    <HydrationBoundary state={state}>
      <div style={srOnlyStyle}>
        <h1>공모전 사이트 세모챌 - 전국 공모전·대외활동 모아보기</h1>
        <p>
          세모챌은 진행 중인 공모전, 마감임박 공모전, 대학생 공모전, 대외활동, 해커톤, 공공데이터
          공모전을 한곳에 모은 공모전 사이트입니다. 공모전 팀원 모집까지 함께 이용해 보세요.
        </p>
      </div>
      <UserHomePage renderedAt={renderedAt} />
    </HydrationBoundary>
  );
}
