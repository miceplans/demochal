import type { generated } from '@semochal/api-client';
import { categories } from '@/data/user-design';

// 탐색 목록 조회 파라미터. 서버 선조회(app/explore/page.tsx)와 ExplorePage가 같은 함수로 만들어
// 쿼리 키가 일치해야 서버에서 채운 첫 화면을 클라이언트가 그대로 이어 쓴다('use client' 모듈 밖에 둔다).

export const EXPLORE_PAGE_SIZE = 16;
export const PRIZE_MIN = 0;
export const PRIZE_MAX = 10_000;

/** `/explore?category=` 진입 값 중 실제 분야만 초기 선택으로 받는다. */
export function initialExploreCategories(initialCategory?: string): string[] {
  return initialCategory && categories.includes(initialCategory) ? [initialCategory] : [];
}

export function exploreChallengeParams(filters: {
  page: number;
  query: string;
  categories: string[];
  targets: string[];
  organizers: string[];
  prize: [number, number];
  includeClosed: boolean;
  sort: string;
}): NonNullable<Parameters<typeof generated.listChallenges>[0]> {
  const { prize } = filters;
  return {
    limit: EXPLORE_PAGE_SIZE,
    page: filters.page,
    q: filters.query || undefined,
    category: filters.categories.join(',') || undefined,
    targets: filters.targets.join(',') || undefined,
    organizerType: filters.organizers.join(',') || undefined,
    prizeMin: prize[0] > PRIZE_MIN ? prize[0] : undefined,
    prizeMax: prize[1] < PRIZE_MAX ? prize[1] : undefined,
    includeClosed: filters.includeClosed,
    sort: filters.sort === '마감임박' ? 'deadline' : filters.sort === '인기' ? 'popular' : 'latest',
  };
}

/** 첫 진입(필터·검색어 없음, 1페이지, 마감임박순) 상태의 파라미터. */
export function initialExploreChallengeParams(initialCategory?: string) {
  return exploreChallengeParams({
    page: 1,
    query: '',
    categories: initialExploreCategories(initialCategory),
    targets: [],
    organizers: [],
    prize: [PRIZE_MIN, PRIZE_MAX],
    includeClosed: false,
    sort: '마감임박',
  });
}
