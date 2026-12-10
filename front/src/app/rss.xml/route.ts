import { generated } from '@semochal/api-client';

import { DEFAULT_SITE_ORIGIN, SITE_ORIGIN } from '@/lib/biz';
import { buildRss, type RssChallenge } from '@/lib/rss';
import { configureServerApi } from '@/lib/server-api';

const ORIGIN = SITE_ORIGIN || DEFAULT_SITE_ORIGIN;
const FEED_SIZE = 100;

// sitemap과 같이 1시간 단위로 재생성(ISR)한다 — 크롤러 요청마다 API를 부르지 않는다.
// https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config/revalidate
export const revalidate = 3600;

// 최신 등록순 공개 공모전. API 장애 시에도 빈 채널을 200으로 내려 피드 자체가 깨지지 않게 한다.
export async function GET() {
  let challenges: RssChallenge[] = [];
  if (configureServerApi()) {
    try {
      const { data } = await generated.listChallenges({
        limit: FEED_SIZE,
        includeClosed: false,
        includeDescription: true,
        sort: 'latest',
      });
      challenges = (data.items ?? []).filter((challenge) => challenge.status === 'published');
    } catch (error) {
      console.error('[rss] 콘테스트 목록 조회 실패 — 빈 피드 반환', error);
    }
  }
  return new Response(buildRss(ORIGIN, challenges), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
}
