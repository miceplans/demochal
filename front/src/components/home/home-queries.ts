import {
  HOME_CATEGORY_THEMES,
  type ChallengeThemeSlug,
} from '@/components/categories/challenge-themes';

// 홈 공모전 목록 조회 파라미터. 서버 선조회(app/(public)/page.tsx)와 HomePage가 같은 값을 써야
// 쿼리 키가 일치해 서버에서 채운 목록을 클라이언트가 그대로 이어 쓴다('use client' 모듈 밖에 둔다).

// 추천·마감임박 카드 수: 데스크톱은 4열 2줄, 모바일은 기존처럼 앞 4장만.
export const DESKTOP_GRID_COUNT = 8;

// 부트캠프 섹션 검색어(전용 분야가 없어 제목/분야 ILIKE 검색을 쓴다).
export const BOOTCAMP_QUERY = '부트캠프';

// 지금 가장 인기있는 이벤트: 카테고리(테마)별 인기순 5개.
export const POPULAR_EVENTS_PER_THEME = 5;
export const popularEventsParams = (theme: ChallengeThemeSlug) =>
  ({
    theme,
    sort: 'popular',
    includeClosed: false,
    limit: POPULAR_EVENTS_PER_THEME,
  }) as const;

export const HOME_CHALLENGE_LISTS = {
  // 비로그인·추천 없음일 때 추천 섹션을 채우는 인기순 목록.
  recommendationFallback: { sort: 'popular', includeClosed: false, limit: DESKTOP_GRID_COUNT },
  // 마감 임박순 — 마감일 없는 챌린지를 걸러낼 여유분까지 2배로 받는다.
  deadline: { sort: 'deadline', includeClosed: false, limit: DESKTOP_GRID_COUNT * 2 },
  popular: { sort: 'popular', includeClosed: false, limit: 12 },
  bootcamp: { q: BOOTCAMP_QUERY, includeClosed: false, limit: 5 },
  latest: { sort: 'latest', includeClosed: false, limit: 5 },
  // 인기 이벤트 첫 탭(서버 선조회로 크롤러 HTML에도 담긴다).
  popularEventsFirstTheme: popularEventsParams(HOME_CATEGORY_THEMES[0]!.slug),
} as const;
