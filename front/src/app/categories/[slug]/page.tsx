import { generated } from '@semochal/api-client';
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChallengeListPage } from '@/components/categories/ChallengeListPage';
import {
  findTheme,
  themeHref,
  type ChallengeTheme,
} from '@/components/categories/challenge-themes';
import {
  initialExploreChallengeParams,
  popularTopParams,
} from '@/components/contests/explore-queries';
import { pageMetadata, srOnlyStyle } from '@/lib/seo';
import { prefetchServerQueries } from '@/lib/server-api';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const theme = findTheme((await params).slug);
  if (!theme) notFound();
  return pageMetadata({
    title: `${theme.label} 공모전 - 인기 TOP 10과 진행 중인 공모전`,
    description: `지금 인기 있는 ${theme.label} 공모전 TOP 10과 진행 중인 ${theme.label} 공모전·대외활동을 세모챌에서 한 번에 확인하세요.`,
    path: themeHref(theme.slug),
    keywords: [`${theme.label} 공모전`],
  });
}

// 첫 화면 목록이 서버 HTML에 담기도록 선조회하고, D-day가 하이드레이션 결과와 어긋나지 않게 렌더 시각을 함께 넘긴다.
async function loadThemeQueries(theme: ChallengeTheme) {
  const state = await prefetchServerQueries(
    [popularTopParams(theme.slug), initialExploreChallengeParams(undefined, theme.slug)].map(
      (query) => ({
        queryKey: generated.getListChallengesQueryKey(query),
        fetch: (signal: AbortSignal) => generated.listChallenges(query, { signal }),
      }),
    ),
  );
  return { state, renderedAt: Date.now() };
}

export default async function Page({ params }: Props) {
  const theme = findTheme((await params).slug);
  if (!theme) notFound();
  const { state, renderedAt } = await loadThemeQueries(theme);
  return (
    <HydrationBoundary state={state}>
      <h1 style={srOnlyStyle}>{theme.label} 공모전</h1>
      <ChallengeListPage key={theme.slug} theme={theme} renderedAt={renderedAt} />
    </HydrationBoundary>
  );
}
