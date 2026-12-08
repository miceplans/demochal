import { generated } from '@semochal/api-client';
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ContestDetailPage } from '@/components/contests/ContestDetailPage';
import { DEFAULT_SITE_ORIGIN, SITE_ORIGIN } from '@/lib/biz';
import { JsonLd } from '@/lib/JsonLd';
import { htmlToSingleLine } from '@/lib/plain-text';
import { pageMetadata } from '@/lib/seo';
import { prefetchServerQueries } from '@/lib/server-api';
import { loadPublishedChallenge } from './load-challenge';
import { contestMetaDescription } from './meta-description';

type Challenge = NonNullable<Awaited<ReturnType<typeof loadPublishedChallenge>>>;

type Props = { params: Promise<{ id: string }> };

const ORIGIN = SITE_ORIGIN || DEFAULT_SITE_ORIGIN;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const challenge = await loadPublishedChallenge(id);
  if (!challenge) return { robots: { index: false, follow: false } };
  const description = contestMetaDescription(challenge);
  const base = pageMetadata({
    title: `${challenge.title} - 공모전 정보`,
    description,
    path: `/contests/${id}`,
    keywords: [challenge.title, ...(challenge.hashtags ?? [])],
  });
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: 'article',
      images: challenge.posterUrl ? [{ url: challenge.posterUrl }] : base.openGraph?.images,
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

export default async function Page({ params }: Props) {
  const { id } = await params;
  const challenge = await loadPublishedChallenge(id);
  const { state, renderedAt } = await loadDetailQueries(id, challenge);
  return (
    <HydrationBoundary state={state}>
      {challenge && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: '홈', item: ORIGIN },
              { '@type': 'ListItem', position: 2, name: '공모전 찾기', item: `${ORIGIN}/explore` },
              {
                '@type': 'ListItem',
                position: 3,
                name: challenge.title,
                item: `${ORIGIN}/contests/${id}`,
              },
            ],
          }}
        />
      )}
      {challenge?.eventStartDate && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'Event',
            name: challenge.title,
            description: htmlToSingleLine(challenge.summary ?? challenge.description ?? '').slice(
              0,
              300,
            ),
            url: `${ORIGIN}/contests/${id}`,
            image: challenge.posterUrl ?? undefined,
            // 행사 일정이 없으면 접수 기간으로 대체하지 않고 Event 마크업을 생략한다. 온/오프라인 구분 필드가 없어 개최 방식·장소도 쓰지 않는다.
            startDate: challenge.eventStartDate,
            endDate: challenge.eventEndDate ?? undefined,
            eventStatus: 'https://schema.org/EventScheduled',
            organizer: challenge.organizer
              ? { '@type': 'Organization', name: challenge.organizer }
              : undefined,
            offers: {
              '@type': 'Offer',
              url: `${ORIGIN}/contests/${id}`,
              price: challenge.price ?? 0,
              priceCurrency: 'KRW',
              availability: 'https://schema.org/InStock',
              validThrough: challenge.endDate,
            },
          }}
        />
      )}
      <ContestDetailPage challengeId={id} renderedAt={renderedAt} />
    </HydrationBoundary>
  );
}
