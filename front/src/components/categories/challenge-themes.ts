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
  // 대외활동·강연은 한 테마로 합쳤다. 예전 /categories/lecture는 THEME_REDIRECTS로 이 테마에 보낸다.
  {
    slug: 'extracurricular',
    label: '대외활동/강연',
    categories: ['대외활동/강연', '대외활동', '강연/강의'],
  },
];

/** 합쳐져 없어진 테마 slug → 대신 보여줄 테마. */
export const THEME_REDIRECTS: Partial<Record<string, ChallengeThemeSlug>> = {
  lecture: 'extracurricular',
};

// 홈 상단 아이콘 줄에서 빼는 테마(대외활동/강연은 상단 메뉴·탐색 탭에서 제공). 배열 순서를 바꿔도 홈 노출이 바뀌지 않게 slug로 고정한다.
const HOME_EXCLUDED_THEMES = new Set<ChallengeThemeSlug>(['extracurricular']);
export const HOME_CATEGORY_THEMES = CHALLENGE_THEMES.filter(
  (theme) => !HOME_EXCLUDED_THEMES.has(theme.slug),
);

export const findTheme = (slug: string) => CHALLENGE_THEMES.find((theme) => theme.slug === slug);
export const themeHref = (slug: ChallengeThemeSlug) => `/categories/${slug}`;
export const themeIcon = (slug: ChallengeThemeSlug) => `/assets/category-icons/light/${slug}.webp`;
