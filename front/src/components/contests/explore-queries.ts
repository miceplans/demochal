import type { generated } from '@semochal/api-client';
import {
  categories,
  challengeTargets,
  organizerTypes,
  regionGroups,
  roles,
} from '@/data/user-design';

// 탐색 목록 조회 파라미터. 서버 선조회(app/explore·categories)와 ChallengeListPage가 같은 함수로 만들어
// 쿼리 키가 일치해야 서버에서 채운 첫 화면을 클라이언트가 그대로 이어 쓴다('use client' 모듈 밖에 둔다).

export const EXPLORE_PAGE_SIZE = 32;
export const PRIZE_MIN = 0;
export const PRIZE_MAX = 10_000;

/** `/explore?category=` 진입 값 중 실제 분야만 초기 선택으로 받는다. */
export function initialExploreCategories(initialCategory?: string): string[] {
  return initialCategory && categories.includes(initialCategory) ? [initialCategory] : [];
}

/** `/explore?target=` 진입 값 중 실제 참가 대상만 초기 선택으로 받는다. */
export function initialExploreTargets(target?: string): string[] {
  return challengeTargets.filter((value) => value === target);
}

/** `/explore?organizer=` 진입 값 중 실제 주최기관 유형만 초기 선택으로 받는다. */
export function initialExploreOrganizers(organizer?: string): string[] {
  return organizerTypes.filter((value) => value === organizer);
}

// 정렬 탭 라벨 ↔ API sort 값. `/explore?sort=popular`처럼 URL로 들어온 값도 이 표로만 받는다.
export const EXPLORE_SORTS = [
  { label: '마감임박', value: 'deadline' },
  { label: '최신', value: 'latest' },
  { label: '인기', value: 'popular' },
  { label: '합격확률', value: 'passRate' },
] as const;
export const DEFAULT_EXPLORE_SORT = '마감임박';

/** `/explore?sort=` 진입 값(API sort 값)을 정렬 탭 라벨로 바꾼다. 모르는 값이면 기본 정렬. */
export function initialExploreSort(sort?: string): string {
  return EXPLORE_SORTS.find((option) => option.value === sort)?.label ?? DEFAULT_EXPLORE_SORT;
}

type ListParams = NonNullable<Parameters<typeof generated.listChallenges>[0]>;

export function exploreChallengeParams(filters: {
  page: number;
  query: string;
  categories: string[];
  targets: string[];
  organizers: string[];
  prize: [number, number];
  includeClosed: boolean;
  sort: string;
  /** 홈 카테고리(카테고리 페이지). */
  theme?: ListParams['theme'];
  /** 카테고리 페이지의 세부 주제. */
  topic?: string;
}): ListParams {
  const { prize } = filters;
  return {
    theme: filters.theme,
    topic: filters.topic || undefined,
    limit: EXPLORE_PAGE_SIZE,
    page: filters.page,
    q: filters.query || undefined,
    category: filters.categories.join(',') || undefined,
    targets: filters.targets.join(',') || undefined,
    organizerType: filters.organizers.join(',') || undefined,
    prizeMin: prize[0] > PRIZE_MIN ? prize[0] : undefined,
    prizeMax: prize[1] < PRIZE_MAX ? prize[1] : undefined,
    includeClosed: filters.includeClosed,
    sort: EXPLORE_SORTS.find((option) => option.label === filters.sort)?.value ?? 'latest',
  };
}

/** `?page=` 진입 값. 1~9999 정수만 받고 그 밖에는 1페이지로 본다. */
export function parsePageParam(value?: string | string[]): number {
  return typeof value === 'string' && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;
}

/** 페이지 번호 링크 주소. 1페이지는 쿼리 없는 대표 주소를 쓴다. */
export function listPageHref(basePath: string, page: number): string {
  return page > 1 ? `${basePath}?page=${page}` : basePath;
}

/** 첫 진입(필터·검색어 없음, 마감임박순) 상태의 파라미터. */
export function initialExploreChallengeParams(
  initialCategory?: string,
  theme?: ListParams['theme'],
  page = 1,
) {
  return exploreChallengeParams({
    page,
    query: '',
    categories: initialExploreCategories(initialCategory),
    targets: [],
    organizers: [],
    prize: [PRIZE_MIN, PRIZE_MAX],
    includeClosed: false,
    sort: DEFAULT_EXPLORE_SORT,
    theme,
  });
}

/** 합격 확률 높은 공모전 전용 페이지 주소. 메뉴·배너·섹션 '더보기'가 모두 이곳으로 보낸다. */
export const PASS_RATE_HREF = '/explore/pass-rate';

/** 합격 확률 페이지의 분야·페이지 링크. 기본값(전체·1페이지)은 주소에 남기지 않는다. */
export function passRateHref(theme?: ListParams['theme'], page = 1): string {
  const params = new URLSearchParams();
  if (theme) params.set('theme', theme);
  if (page > 1) params.set('page', String(page));
  const search = params.toString();
  return search ? `${PASS_RATE_HREF}?${search}` : PASS_RATE_HREF;
}

export function passRateParams(theme: ListParams['theme'], page: number): ListParams {
  return { theme, sort: 'passRate', includeClosed: false, limit: EXPLORE_PAGE_SIZE, page };
}

/** 인기 TOP 10. 카테고리가 없으면 전체 공모전에서 뽑는다. */
export function popularTopParams(theme?: ListParams['theme']): ListParams {
  return { theme, sort: 'popular', includeClosed: false, limit: 10 };
}

/** `/teams?role=` 진입 값 중 실제 역할만 초기 선택으로 받는다. */
export function initialTeamRoles(initialRole?: string): string[] {
  return initialRole && roles.includes(initialRole) ? [initialRole] : [];
}

/** `/teams?region=` 진입 값 중 실제 지역 묶음만 초기 선택으로 받는다. */
export function initialTeamRegions(region?: string): string[] {
  return regionGroups.map((group) => group.label).filter((label) => label === region);
}

// 팀 탐색 목록 조회 파라미터. 서버 선조회(app/teams/page.tsx)와 TeamExplorePage가 같은 함수로 만들어 쿼리 키를 맞춘다.
export function exploreTeamParams(filters: {
  challengeId: string;
  roles: string[];
  regionLabels: string[];
  query: string;
}): NonNullable<Parameters<typeof generated.listTeams>[0]> {
  return {
    challengeId: filters.challengeId || undefined,
    role: filters.roles.join(',') || undefined,
    region:
      regionGroups
        .filter((group) => filters.regionLabels.includes(group.label))
        .flatMap((group) => group.members)
        .join(',') || undefined,
    q: filters.query || undefined,
  };
}
