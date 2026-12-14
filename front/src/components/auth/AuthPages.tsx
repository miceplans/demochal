'use client';
import Link from 'next/link';
import styled from '@emotion/styled';
import { UserShell, Logo } from '@/components/common/UserShell';
import { Icon, Stack } from '@/components/common/Primitives';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { needsOnboarding, useAuth } from '@/features/auth/AuthProvider';
import {
  SOCIAL_ICONS,
  SOCIAL_PROVIDERS,
  socialLoginUrl,
  type SocialProvider,
} from '@/features/auth/social-login';
const Login = styled.div({
  minHeight: 610,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 40,
  [mobile]: { minHeight: 'calc(100dvh - 72px)', padding: '40px 16px', gap: 64 },
});
const Social = styled(Link)<{ provider: string }>(({ provider }) => ({
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  gap: 16,
  height: 30,
  width: 276,
  borderRadius: 4,
  ...textStyle.label,
  background: provider === 'Kakao' ? '#fee500' : provider === 'Naver' ? '#06be34' : c.white,
  color: provider === 'Naver' ? c.white : c.gray900,
  border: provider === 'Google' ? `0.5px solid ${c.gray200}` : 0,
  [mobile]: {
    width: 'min(358px, calc(100vw - 32px))',
    height: 48,
    fontSize: textStyle.mCardTitle.fontSize,
    borderRadius: 8,
  },
}));
export function LoginPage({ next = null }: { next?: string | null }) {
  // 온보딩 완료 여부는 서버 onboardingSurvey만 기준으로 본다(로컬 플래그 없음).
  const { user } = useAuth();
  const afterLoginHref = user && !needsOnboarding(user) ? '/' : '/onboarding/activity';
  const startSocialLogin = (provider: SocialProvider) => {
    // 소셜 로그인은 Next 라우트가 아니라 API(프록시 /api 포함)의 OAuth 시작 엔드포인트라 전체 페이지 이동이 맞다.
    window.location.assign(socialLoginUrl(provider, { next }));
  };

  return (
    <UserShell compact navigation={false} footer={false} hideMobileHeader>
      <Login>
        <Stack gap={4} style={{ alignItems: 'center' }}>
          <Logo dot />
          <p style={{ fontSize: mobileFontSize(11) }}>세상의 모든 챌린지</p>
        </Stack>
        <Stack gap={8}>
          {SOCIAL_PROVIDERS.map((provider) => (
            <Social
              key={provider}
              href={afterLoginHref}
              provider={provider}
              onClick={(event) => {
                event.preventDefault();
                startSocialLogin(provider);
              }}
            >
              <Icon {...SOCIAL_ICONS[provider]} />
              <span>{provider}계정으로 계속하기</span>
            </Social>
          ))}
        </Stack>
      </Login>
    </UserShell>
  );
}
