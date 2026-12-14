/** 소셜 로그인 제공자 — 일반 로그인과 비즈 로그인이 같은 OAuth 앱·콜백을 쓴다. */
export const SOCIAL_PROVIDERS = ['Kakao', 'Google', 'Naver'] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

const SOCIAL_LOGIN_PATHS: Record<SocialProvider, string> = {
  Kakao: '/auth/social/kakao',
  Google: '/auth/google',
  Naver: '/auth/social/naver',
};

/** 제공자 버튼 아이콘(Primitives `Icon`)과 크기. */
export const SOCIAL_ICONS: Record<
  SocialProvider,
  { name: 'imgImage1' | 'imgImage2' | 'imgImage3'; width: number; height: number }
> = {
  Kakao: { name: 'imgImage2', width: 13, height: 13 },
  Google: { name: 'imgImage1', width: 12, height: 13 },
  Naver: { name: 'imgImage3', width: 18, height: 18 },
};

/**
 * API(프록시 /api 포함)의 OAuth 시작 주소. `bizOrigin`을 주면 서버가 FRONTEND_ORIGIN 목록에 있는
 * 오리진일 때만 로그인 후 그 비즈 오리진의 `next`로 돌려보낸다.
 */
export function socialLoginUrl(
  provider: SocialProvider,
  { next, bizOrigin }: { next?: string | null; bizOrigin?: string } = {},
) {
  const apiOrigin = process.env.NEXT_PUBLIC_API_URL ?? '/api';
  const params = new URLSearchParams();
  if (next) params.set('next', next);
  if (bizOrigin) params.set('bizOrigin', bizOrigin);
  const query = params.toString();
  return `${apiOrigin.replace(/\/$/, '')}${SOCIAL_LOGIN_PATHS[provider]}${query ? `?${query}` : ''}`;
}
