import type { generated } from '@semochal/api-client';

type ListParams = NonNullable<Parameters<typeof generated.listChallenges>[0]>;
export type ChallengeThemeSlug = NonNullable<ListParams['theme']>;

export interface ChallengeTheme {
  slug: ChallengeThemeSlug;
  label: string;
  /** 왼쪽 세부 분야 메뉴 — 서버 challenges.category 값. 나눌 분야가 없으면 '전체'만 보여준다. */
  categories: string[];
}

// 홈 카테고리 아이콘·카테고리 페이지 목록. slug별 포함 조건은 서버 challenge-themes.ts가 정한다.
// 화면 노출 순서이며, 비슷한 색 아이콘이 붙지 않게 섞어 둔다.
export const CHALLENGE_THEMES: ChallengeTheme[] = [
  { slug: 'it', label: 'IT', categories: ['IT/SW', '과학'] },
  { slug: 'planning-idea', label: '기획/아이디어', categories: ['기획', '네이밍/슬로건'] },
  { slug: 'global', label: '해외', categories: [] },
  { slug: 'design', label: '디자인', categories: ['디자인', '미술', '만화/캐릭터', '건축'] },
  { slug: 'marketing', label: '광고/마케팅', categories: ['광고/마케팅', '홍보'] },
  { slug: 'literature', label: '문학', categories: ['문학', '논문'] },
  { slug: 'video-photo', label: '영상/사진', categories: ['영상/UCC', '사진'] },
  { slug: 'startup-career', label: '창업/취업', categories: [] },
  { slug: 'sports', label: '운동', categories: [] },
  { slug: 'lifestyle', label: '생활', categories: [] },
  { slug: 'public-social', label: '사회/공공', categories: [] },
  { slug: 'finance', label: '금융', categories: [] },
];

export const findTheme = (slug: string) => CHALLENGE_THEMES.find((theme) => theme.slug === slug);
export const themeHref = (slug: ChallengeThemeSlug) => `/categories/${slug}`;
export const themeIcon = (slug: ChallengeThemeSlug) => `/assets/category-icons/${slug}.webp`;

export const THEME_PAGE_SIZE = 16;
export const THEME_SORTS = [
  { label: '마감임박순', value: 'deadline' },
  { label: '최신순', value: 'latest' },
  { label: '인기순', value: 'popular' },
] as const;
export type ThemeSort = (typeof THEME_SORTS)[number]['value'];

// 서버 선조회(app/categories/[slug]/page.tsx)와 CategoryPage가 같은 함수를 써야 쿼리 키가 일치한다.
export function themeTopParams(theme: ChallengeThemeSlug): ListParams {
  return { theme, sort: 'popular', includeClosed: false, limit: 10 };
}

export function themeListParams(
  theme: ChallengeThemeSlug,
  filters: { category?: string; targets?: string[]; sort?: ThemeSort; page?: number } = {},
): ListParams {
  return {
    theme,
    category: filters.category || undefined,
    targets: filters.targets?.join(',') || undefined,
    sort: filters.sort ?? 'deadline',
    includeClosed: false,
    page: filters.page ?? 1,
    limit: THEME_PAGE_SIZE,
  };
}
