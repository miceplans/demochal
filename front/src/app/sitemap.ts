import { generated } from '@semochal/api-client';
import type { MetadataRoute } from 'next';

import { CHALLENGE_THEMES, themeHref } from '@/components/categories/challenge-themes';
import { PASS_RATE_HREF } from '@/components/contests/explore-queries';
import { contestHref } from '@/components/contests/contest-links';
import { DEFAULT_SITE_ORIGIN, SITE_ORIGIN } from '@/lib/biz';
import { configureServerApi } from '@/lib/server-api';

const ORIGIN = SITE_ORIGIN || DEFAULT_SITE_ORIGIN;

// 공고 수만큼 목록 API를 순차 조회해 응답이 수 초 걸리므로(크롤러 타임아웃 위험) 요청마다 만들지 않고
// 1시간 단위로 재생성(ISR)한다. 빌드 시점에 API에 닿지 않아 정적 경로만 담겨도 다음 재생성에서 채워진다.
// https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config/revalidate
export const revalidate = 3600;

// 사이트맵 프로토콜 한도는 파일당 50,000 URL — 정적 경로 몫을 빼고 남는 만큼만 담는다.
const MAX_URLS = 50_000;
const PAGE_SIZE = 100;
const MAX_PAGES = 500;

// 공개(published) 콘테스트만 /contests/{id}로 열거한다. draft는 목록 API가, closed는 includeClosed=false가 거른다.
// lastModified는 공고 내용·상태가 마지막으로 바뀐 updatedAt(없으면 createdAt)이며 빌드 시각을 쓰지 않는다(#354).
async function contestEntries(limit: number): Promise<MetadataRoute.Sitemap> {
  if (!configureServerApi()) return [];
  const entries: MetadataRoute.Sitemap = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES && entries.length < limit; page += 1) {
    const { data } = await generated.listChallenges({
      limit: PAGE_SIZE,
      includeClosed: false,
      cursor,
    });
    for (const challenge of data.items ?? []) {
      if (challenge.status !== 'published') continue;
      const modifiedAt = challenge.updatedAt ?? challenge.createdAt;
      entries.push({
        url: `${ORIGIN}${contestHref(challenge.id, challenge.publicNo)}`,
        lastModified: modifiedAt ? new Date(modifiedAt) : undefined,
        changeFrequency: 'daily',
        priority: 0.8,
      });
    }
    if (!data.nextCursor) break;
    cursor = data.nextCursor;
  }
  return entries.slice(0, limit);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${ORIGIN}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${ORIGIN}/explore`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${ORIGIN}${PASS_RATE_HREF}`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${ORIGIN}/teams`, changeFrequency: 'daily', priority: 0.7 },
    ...CHALLENGE_THEMES.map(({ slug }) => ({
      url: `${ORIGIN}${themeHref(slug)}`,
      changeFrequency: 'daily' as const,
      priority: 0.8,
    })),
    // 약관·정책 페이지는 noindex(legalPageMetadata)라 sitemap에 넣지 않는다.
  ];

  // API 장애가 sitemap 전체(정적 경로 포함)를 500으로 만들지 않게 동적 항목만 비운다.
  try {
    return [...staticEntries, ...(await contestEntries(MAX_URLS - staticEntries.length))];
  } catch (error) {
    console.error('[sitemap] 콘테스트 목록 조회 실패 — 정적 경로만 반환', error);
    return staticEntries;
  }
}
