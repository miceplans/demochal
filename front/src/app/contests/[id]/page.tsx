import { generated } from '@semochal/api-client';
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContestDetailPage } from '@/components/contests/ContestDetailPage';
import { DEFAULT_SITE_ORIGIN, SITE_ORIGIN } from '@/lib/biz';
import { JsonLd } from '@/lib/JsonLd';
import { pageMetadata } from '@/lib/seo';
import { prefetchServerQueries } from '@/lib/server-api';
import { redirectToCanonical, type ContestSearchParams } from './canonical-redirect';
import { loadChallenge } from './load-challenge';
import { contestMetaDescription } from './meta-description';

type Challenge = NonNullable<Awaited<ReturnType<typeof loadChallenge>>['challenge']>;

type Props = { params: Promise<{ id: string }>; searchParams: ContestSearchParams };

const ORIGIN = SITE_ORIGIN || DEFAULT_SITE_ORIGIN;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { challenge, ref, missing } = await loadChallenge(id);
  if (missing) notFound();
  if (!challenge) return { robots: { index: false, follow: false } };
  const description = contestMetaDescription(challenge);
  const base = pageMetadata({
    title: `${challenge.title} - 공모전 정보`,
    description,
    path: `/contests/${ref?.key ?? id}`,
    keywords: [challenge.title, ...(challenge.hashtags ?? [])],
  });
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: 'article',
      images: challenge.posterUrl ? [{ url: challenge.posterUrl }] : base.openGraph?.images,
    },
    // 공유 카드 이미지가 og:image(포스터)와 어긋나지 않게 twitter:image도 포스터로 맞춘다.
    twitter: {
      ...base.twitter,
      images: challenge.posterUrl ? [challenge.posterUrl] : base.twitter?.images,
    },
  };
}

// 본문·유사 공모전 링크가 서버 HTML에 담기도록 클라이언트 쿼리 캐시를 미리 채운다(크롤러용, 실패 시 클라이언트 조회).
// D-day·마감 여부가 서버 HTML과 하이드레이션 결과에서 어긋나지 않게 렌더 시각(renderedAt)을 함께 넘긴다.
async function loadDetailQueries(id: string, challenge: Challenge | null) {
  const state = await prefetchServerQueries([
    {
      queryKey: generated.getGetChallengeQueryKey(id),
      data: challenge ? { status: 200, data: challenge } : null,
    },
    ...(challenge
      ? [
          {
            queryKey: generated.getListSimilarChallengesQueryKey(id),
            fetch: (signal: AbortSignal) => generated.listSimilarChallenges(id, { signal }),
          },
        ]
      : []),
  ]);
  return { state, renderedAt: Date.now() };
}

export default async function Page({ params, searchParams }: Props) {
  const { id: routeId } = await params;
  const { challenge, ref, missing } = await loadChallenge(routeId);
  // 없는 공모전은 200 + noindex(soft 404)가 아니라 404로 응답한다.
  if (missing) notFound();
  if (ref) await redirectToCanonical(routeId, ref.key, searchParams);
  const id = ref?.id ?? routeId;
  const url = `${ORIGIN}/contests/${ref?.key ?? id}`;
  const { state, renderedAt } = await loadDetailQueries(id, challenge);
  return (
    <HydrationBoundary state={state}>
      {challenge && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            '@id': url + '#webpage',
            url,
            name: challenge.title,
            inLanguage: 'ko-KR',
            isPartOf: { '@id': ORIGIN + '/#website' },
            dateModified: challenge.updatedAt,
            breadcrumb: {
              '@id': url + '#breadcrumb',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: '홈', item: ORIGIN },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: '공모전 찾기',
                  item: `${ORIGIN}/explore`,
                },
                {
                  '@type': 'ListItem',
                  position: 3,
                  name: challenge.title,
                  item: url,
                },
              ],
            },
          }}
        />
      )}
      {/* Event 구조화 데이터는 넣지 않는다 — Google 이벤트 리치 결과의 필수 속성 location(장소 또는 온라인 여부)을
          담을 필드가 공고에 없어, 넣으면 Search Console에 오류로만 잡힌다.
          TODO: 공고에 개최 방식·장소 필드가 생기면 Event 마크업을 다시 넣는다.
          https://developers.google.com/search/docs/appearance/structured-data/event#structured-data-type-definitions */}
      <ContestDetailPage challengeId={id} renderedAt={renderedAt} />
    </HydrationBoundary>
  );
}
