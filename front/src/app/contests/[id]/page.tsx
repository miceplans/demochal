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

type Props = { params: Promise<{ id: string }> };

const ORIGIN = SITE_ORIGIN || DEFAULT_SITE_ORIGIN;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const challenge = await loadPublishedChallenge(id);
  if (!challenge) return { robots: { index: false, follow: false } };
  // 상세 안내는 서식 HTML로 저장되므로 태그를 걷어낸 평문으로 요약한다.
  const summary = htmlToSingleLine(challenge.summary ?? challenge.description ?? '');
  const description = `${challenge.title} - ${summary || '공모전 일정·자격·시상 정보'}`.slice(
    0,
    150,
  );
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
      images: challenge.posterUrl ? [{ url: challenge.posterUrl }] : undefined,
    },
  };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const challenge = await loadPublishedChallenge(id);
  // 본문·유사 공모전 링크가 서버 HTML에 담기도록 클라이언트 쿼리 캐시를 미리 채운다(크롤러용, 실패 시 클라이언트 조회).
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
  return (
    <HydrationBoundary state={state}>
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
      <ContestDetailPage challengeId={id} />
    </HydrationBoundary>
  );
}
