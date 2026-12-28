import { generated } from '@semochal/api-client';
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ChallengeListPage } from '@/components/categories/ChallengeListPage';
import {
  initialExploreChallengeParams,
  listPageHref,
  parsePageParam,
  PASS_RATE_HREF,
  popularTopParams,
} from '@/components/contests/explore-queries';
import { JsonLd } from '@/lib/JsonLd';
import { DEFAULT_SITE_ORIGIN, SITE_ORIGIN } from '@/lib/biz';
import { pageMetadata, srOnlyStyle } from '@/lib/seo';
import { isPrefetchedListEmpty, prefetchServerQueries } from '@/lib/server-api';

type SearchParams = Promise<{
  category?: string;
  q?: string;
  sort?: string;
  target?: string;
  organizer?: string;
  page?: string | string[];
}>;

// ?page=는 필터 없는 기본 목록에서만 쓴다. 필터 진입(category·q·sort·target·organizer)은 항상 1페이지다.
async function resolveParams(searchParams: SearchParams) {
  const { category, q, sort, target, organizer, page } = await searchParams;
  const filtered = category || q || sort || target || organizer;
  return {
    filtered: Boolean(filtered),
    category,
    q,
    sort,
    target,
    organizer,
    page: filtered ? 1 : parsePageParam(page),
  };
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { page, filtered } = await resolveParams(searchParams);
  const metadata = pageMetadata({
    title: `공모전 찾기 - 진행 중인 공모전·대외활동 모음${page > 1 ? ` (${page}페이지)` : ''}`,
    description:
      '진행 중인 공모전과 대외활동을 분야·상금·마감일 기준으로 찾아보세요. 마감임박 공모전, 대학생 공모전, 해커톤 정보를 세모챌에서 한 번에 확인할 수 있습니다.',
    path: listPageHref('/explore', page),
    keywords: ['공모전 찾기', '공모전 검색', '진행중인 공모전'],
  });
  return filtered ? { ...metadata, robots: { index: false, follow: true } } : metadata;
}

// D-day가 서버 HTML과 하이드레이션 결과에서 어긋나지 않게 렌더 시각을 함께 넘긴다.
async function loadExploreQueries(category: string | undefined, page: number, skip: boolean) {
  const listParams = initialExploreChallengeParams(category, undefined, page);
  const lists = [listParams, popularTopParams()];
  const state = await prefetchServerQueries(
    skip
      ? []
      : [
          ...lists.map((params) => ({
            queryKey: generated.getListChallengesQueryKey(params),
            fetch: (signal: AbortSignal) => generated.listChallenges(params, { signal }),
          })),
          // 첫 줄 맨 오른쪽 광고는 필터 없는 1페이지에만 나온다. 늦게 끼어들어 목록이 밀리지 않게 함께 채운다.
          ...(page === 1 && !category
            ? [
                {
                  queryKey: generated.getListExploreAdsQueryKey(),
                  fetch: (signal: AbortSignal) => generated.listExploreAds({ signal }),
                },
              ]
            : []),
        ],
  );
  // 공고가 마감돼 줄어든 뒤의 빈 페이지는 200(soft 404) 대신 404로 응답한다.
  const outOfRange =
    page > 1 && isPrefetchedListEmpty(state, generated.getListChallengesQueryKey(listParams));
  return { state, renderedAt: Date.now(), outOfRange };
}

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const { filtered, category, q, sort, target, organizer, page } =
    await resolveParams(searchParams);
  // 합격확률순 예전 주소(북마크·공유 링크)는 전용 페이지로 보낸다. 다른 필터가 함께 있으면 탐색 목록을 그대로 쓴다.
  if (sort === 'passRate' && !(category || q || target || organizer)) redirect(PASS_RATE_HREF);
  // 첫 화면 목록(공모전 상세 링크)이 서버 HTML에 담기도록 클라이언트 쿼리 캐시를 미리 채운다(크롤러용).
  // ?q= 진입은 마운트 뒤 검색어가 들어가 목록이 바로 바뀌므로, 기본 목록이 잠깐 보이지 않게 선조회하지 않는다.
  // ?sort= 진입은 기본 정렬 목록과 다르므로 역시 선조회하지 않는다.
  // ?target=·?organizer= 진입도 기본 목록과 달라 선조회하지 않는다.
  const { state, renderedAt, outOfRange } = await loadExploreQueries(
    category,
    page,
    Boolean(q || sort || target || organizer),
  );
  if (outOfRange) notFound();
  const origin = SITE_ORIGIN || DEFAULT_SITE_ORIGIN;
  const url = origin + listPageHref('/explore', page);
  return (
    <HydrationBoundary state={state}>
      {!filtered && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            '@id': url + '#webpage',
            url,
            name: '공모전 찾기 - 진행 중인 공모전·대외활동 모음',
            isPartOf: { '@id': origin + '/#website' },
          }}
        />
      )}
      <h1 style={srOnlyStyle}>공모전 찾기 - 진행 중인 공모전·대외활동 모음</h1>
      <ChallengeListPage
        key={`${category ?? ''}|${q ?? ''}|${sort ?? ''}|${target ?? ''}|${organizer ?? ''}`}
        initialCategory={category}
        initialQuery={q}
        initialSort={sort}
        initialTarget={target}
        initialOrganizer={organizer}
        initialPage={page}
        renderedAt={renderedAt}
      />
    </HydrationBoundary>
  );
}
