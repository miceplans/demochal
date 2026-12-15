import { generated } from '@semochal/api-client';
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { ChallengeListPage } from '@/components/categories/ChallengeListPage';
import {
  findTheme,
  THEME_REDIRECTS,
  themeHref,
  type ChallengeTheme,
} from '@/components/categories/challenge-themes';
import {
  initialExploreChallengeParams,
  listPageHref,
  parsePageParam,
  popularTopParams,
} from '@/components/contests/explore-queries';
import { pageMetadata, srOnlyStyle } from '@/lib/seo';
import { isPrefetchedListEmpty, prefetchServerQueries } from '@/lib/server-api';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

// 합쳐진 테마의 예전 주소(/categories/finance 등)는 합친 테마로 영구 이동한다.
function resolveTheme(slug: string) {
  const redirectTo = THEME_REDIRECTS[slug];
  if (redirectTo) permanentRedirect(themeHref(redirectTo));
  return findTheme(slug);
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const theme = resolveTheme((await params).slug);
  if (!theme) notFound();
  const page = parsePageParam((await searchParams).page);
  return pageMetadata({
    title: `${theme.label} 공모전 - 인기 TOP 10과 진행 중인 공모전${page > 1 ? ` (${page}페이지)` : ''}`,
    description: `지금 인기 있는 ${theme.label} 공모전 TOP 10과 진행 중인 ${theme.label} 공모전·대외활동을 세모챌에서 한 번에 확인하세요.`,
    path: listPageHref(themeHref(theme.slug), page),
    keywords: [`${theme.label} 공모전`],
  });
}

// 첫 화면 목록이 서버 HTML에 담기도록 선조회하고, D-day가 하이드레이션 결과와 어긋나지 않게 렌더 시각을 함께 넘긴다.
async function loadThemeQueries(theme: ChallengeTheme, page: number) {
  const listParams = initialExploreChallengeParams(undefined, theme.slug, page);
  const state = await prefetchServerQueries(
    [popularTopParams(theme.slug), listParams].map((query) => ({
      queryKey: generated.getListChallengesQueryKey(query),
      fetch: (signal: AbortSignal) => generated.listChallenges(query, { signal }),
    })),
  );
  // 공고가 마감돼 줄어든 뒤의 빈 페이지는 200(soft 404) 대신 404로 응답한다.
  const outOfRange =
    page > 1 && isPrefetchedListEmpty(state, generated.getListChallengesQueryKey(listParams));
  return { state, renderedAt: Date.now(), outOfRange };
}

export default async function Page({ params, searchParams }: Props) {
  const theme = resolveTheme((await params).slug);
  if (!theme) notFound();
  const page = parsePageParam((await searchParams).page);
  const { state, renderedAt, outOfRange } = await loadThemeQueries(theme, page);
  if (outOfRange) notFound();
  return (
    <HydrationBoundary state={state}>
      <h1 style={srOnlyStyle}>{theme.label} 공모전</h1>
      <ChallengeListPage
        key={theme.slug}
        theme={theme}
        renderedAt={renderedAt}
        initialPage={page}
      />
    </HydrationBoundary>
  );
}
