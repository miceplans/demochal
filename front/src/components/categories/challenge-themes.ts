import type { generated } from '@semochal/api-client';

type ListParams = NonNullable<Parameters<typeof generated.listChallenges>[0]>;
export type ChallengeThemeSlug = NonNullable<ListParams['theme']>;

export interface ChallengeTheme {
  slug: ChallengeThemeSlug;
  label: string;
  /** 왼쪽 세부 주제 메뉴 — 서버 challenge-themes.ts의 topics 키. 나눌 주제가 없으면 '전체'만 보여준다. */
  topics: string[];
}

// 공모전 카테고리 12개(화면 노출 순서). 라벨은 data/user-design.ts의 categories와 같고,
// slug·주제별 포함 조건은 서버 challenge-themes.ts가 정한다.
export const CHALLENGE_THEMES: ChallengeTheme[] = [
  { slug: 'it', label: 'IT/과학', topics: ['IT', '과학'] },
  { slug: 'planning-idea', label: '기획/아이디어', topics: ['기획', '아이디어'] },
  { slug: 'startup-career', label: '창업/취업', topics: ['창업', '취업'] },
  { slug: 'marketing', label: '광고/마케팅', topics: ['광고', '마케팅'] },
  { slug: 'video-photo', label: '미디어/콘텐츠', topics: ['미디어', '콘텐츠'] },
  { slug: 'design', label: '디자인/예술', topics: ['디자인', '예술'] },
  { slug: 'literature', label: '문학/학술', topics: ['문학', '학술'] },
  { slug: 'sports', label: '스포츠/e-스포츠', topics: ['스포츠', 'e-스포츠'] },
  { slug: 'lifestyle', label: '생활/사회', topics: ['생활', '사회'] },
  { slug: 'global', label: '글로벌/어린이', topics: ['글로벌', '어린이'] },
  { slug: 'extracurricular', label: '대외활동', topics: [] },
  { slug: 'lecture', label: '강연/교육', topics: ['강연', '교육'] },
];

/** 합쳐져 없어진 테마 slug → 대신 보여줄 테마. */
export const THEME_REDIRECTS: Partial<Record<string, ChallengeThemeSlug>> = {
  'public-social': 'lifestyle',
  finance: 'lifestyle',
};

export const findTheme = (slug: string) => CHALLENGE_THEMES.find((theme) => theme.slug === slug);
export const themeHref = (slug: ChallengeThemeSlug) => `/categories/${slug}`;
export const themeIcon = (slug: ChallengeThemeSlug) => `/assets/category-icons/light/${slug}.webp`;
