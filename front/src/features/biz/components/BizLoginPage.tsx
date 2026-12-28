'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { useToast } from '@/components/common/Toast';
import { Icon } from '@/components/common/Primitives';
import {
  SOCIAL_ICONS,
  SOCIAL_PROVIDERS,
  socialLoginUrl,
  type SocialProvider,
} from '@/features/auth/social-login';
import { BizGlobalStyles, Logo, useBizHref } from '@/components/biz/BizShell';

export function BizLoginPage() {
  const hrefOf = useBizHref();
  const toast = useToast();
  // 소셜 로그인 실패 시 서버 콜백이 /biz/login?error=...로 돌려보낸다.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('error')) {
      toast.error('소셜 로그인에 실패했어요.', '잠시 후 다시 시도해주세요.');
    }
    // 마운트 시 한 번만 안내한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 소셜 로그인 뒤에는 비즈 가입 화면으로 돌아온다 — 기관이 없으면 약관 동의·기관 정보를 받고,
  // 이미 기관 회원이면 가입 화면이 콘솔로 보낸다.
  const startSocialLogin = (provider: SocialProvider) => {
    // OAuth 시작은 API 엔드포인트라 전체 페이지 이동이 맞다.
    window.location.assign(
      socialLoginUrl(provider, { next: hrefOf('/signup'), bizOrigin: window.location.origin }),
    );
  };

  return (
    <Wrap>
      {BizGlobalStyles}
      <Card>
        <Header>
          <Logo size={31} />
          <Title>기업 로그인</Title>
        </Header>
        <SocialSection aria-label="소셜 로그인">
          {SOCIAL_PROVIDERS.map((provider) => (
            <SocialButton
              key={provider}
              type="button"
              provider={provider}
              onClick={() => startSocialLogin(provider)}
            >
              <SocialIcon>
                <Icon {...SOCIAL_ICONS[provider]} />
              </SocialIcon>
              <span>{provider}계정으로 계속하기</span>
            </SocialButton>
          ))}
        </SocialSection>
        <SignupPrompt>
          아직 계정이 없나요? <SignupLink href={hrefOf('/signup')}>회원가입</SignupLink>
        </SignupPrompt>
      </Card>
    </Wrap>
  );
}

const Wrap = styled.div({
  minHeight: '100vh',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  padding: '80px 120px',
  background: c.gray50,
  [mobile]: { padding: '40px 16px' },
});
const Card = styled.div({
  width: '100%',
  maxWidth: 440,
  display: 'flex',
  flexDirection: 'column',
  gap: 40,
  padding: '48px 40px',
  border: `1px solid ${c.gray100}`,
  borderRadius: 16,
  background: c.white,
  [mobile]: { padding: '40px 20px' },
});
const Header = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 24,
});
const Title = styled.h1({ margin: 0, ...textStyle.h2_2, color: c.gray900 });
const SocialSection = styled.section({ display: 'flex', flexDirection: 'column', gap: 8 });
// 제공자 브랜드 색은 일반 로그인(AuthPages) 버튼과 같다.
const SocialButton = styled('button', { shouldForwardProp: (prop) => prop !== 'provider' })<{
  provider: SocialProvider;
}>(({ provider }) => ({
  position: 'relative',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  height: 50,
  borderRadius: 12,
  ...textStyle.mListText,
  fontWeight: 700,
  background: provider === 'Kakao' ? '#fee500' : provider === 'Naver' ? '#06be34' : c.white,
  color: provider === 'Naver' ? c.white : c.gray900,
  border: provider === 'Google' ? `0.5px solid ${c.gray200}` : 0,
}));
// 아이콘은 버튼 왼쪽에 고정하고 글자는 버튼 가운데에 둔다.
const SocialIcon = styled.span({ position: 'absolute', left: 20, display: 'flex' });
const SignupPrompt = styled.p({
  margin: 0,
  textAlign: 'center',
  ...textStyle.mInfoText,
  color: c.gray700,
});
const SignupLink = styled(Link)({
  color: c.primary,
  textDecoration: 'underline',
  textUnderlineOffset: 3,
});
