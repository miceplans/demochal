import { ApiError, generated } from '@semochal/api-client';
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PublicBusinessProfilePage } from '@/components/businesses/PublicBusinessProfilePage';
import { pageMetadata, srOnlyStyle } from '@/lib/seo';
import { configureServerApi, prefetchServerQueries } from '@/lib/server-api';
import { isUuid } from '@/lib/uuid';

type Props = { params: Promise<{ id: string }> };

type Business = Extract<
  Awaited<ReturnType<typeof generated.getPublicBusiness>>,
  { status: 200 }
>['data'];

// 메타데이터와 본문 선조회가 같은 응답을 쓰도록 요청 단위로 한 번만 조회한다.
// 형식이 틀린 ID·공개 API 404만 missing으로 보고, 장애·타임아웃은 클라이언트 조회에 맡긴다.
const loadBusiness = cache(
  async (id: string): Promise<{ business: Business | null; missing: boolean }> => {
    if (!isUuid(id)) return { business: null, missing: true };
    if (!configureServerApi()) return { business: null, missing: false };
    try {
      const res = await generated.getPublicBusiness(id, { signal: AbortSignal.timeout(2_000) });
      return { business: res.status === 200 ? res.data : null, missing: false };
    } catch (error) {
      // HttpClient는 2xx가 아니면 ApiError를 던진다 — 404만 '없는 기관'으로 본다.
      return { business: null, missing: error instanceof ApiError && error.status === 404 };
    }
  },
);

// 기관명을 title에 담아 기본 사이트 title(메인과 동일)로 나가지 않게 한다. 조회 실패 시 색인하지 않는다.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { business, missing } = await loadBusiness(id);
  if (missing) notFound();
  const name = business?.name;
  if (!name) return { title: '기업 프로필', robots: { index: false, follow: true } };
  return pageMetadata({
    title: `${name} - 기업 프로필`,
    description: `${name}이(가) 세모챌에서 진행하는 공모전·챌린지와 기업 정보를 확인하세요.`,
    path: `/businesses/${id}`,
    keywords: [name],
  });
}

// 기관 소개·진행 공모전 링크가 서버 HTML에 담기도록 클라이언트 쿼리 캐시를 미리 채운다(크롤러용).
// D-day가 서버 HTML과 하이드레이션 결과에서 어긋나지 않게 렌더 시각(renderedAt)을 함께 넘긴다.
async function loadProfileQueries(id: string, business: Business | null) {
  const state = await prefetchServerQueries([
    {
      queryKey: generated.getGetPublicBusinessQueryKey(id),
      data: business ? { status: 200, data: business } : null,
    },
    ...(business
      ? [
          {
            queryKey: generated.getGetPublicBusinessChallengesQueryKey(id),
            fetch: (signal: AbortSignal) => generated.getPublicBusinessChallenges(id, { signal }),
          },
        ]
      : []),
  ]);
  return { state, renderedAt: Date.now() };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const { business, missing } = await loadBusiness(id);
  if (missing) notFound();
  const { state, renderedAt } = await loadProfileQueries(id, business);
  return (
    <HydrationBoundary state={state}>
      {/* 화면 상단 제목은 h1이 아니다(UserShell) — 기관명을 검색엔진용 h1로 둔다. */}
      {business?.name && <h1 style={srOnlyStyle}>{business.name} 기업 프로필</h1>}
      <PublicBusinessProfilePage businessId={id} renderedAt={renderedAt} />
    </HydrationBoundary>
  );
}
