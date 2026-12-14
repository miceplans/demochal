'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import styled from '@emotion/styled';
import { useQueryClient } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import { colors as c, shadows as s, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { useToast } from '@/components/common/Toast';
import { Icon } from '@/components/common/Primitives';
import {
  SOCIAL_ICONS,
  SOCIAL_PROVIDERS,
  socialLoginUrl,
  type SocialProvider,
} from '@/features/auth/social-login';
// import { MfaStep } from '@/features/auth/components/MfaStep';
import { BizGlobalStyles, Logo, PrimaryButton, useBizHref } from '@/components/biz/BizShell';
// import type { MfaChallenge, MfaUser } from '@/features/auth/mfa-types';

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

export function BizLoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const hrefOf = useBizHref();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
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
  // TODO(2FA): 2단계 인증 임시 비활성화 — 재활성화 시 주석 해제.
  // const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  //
  // const enter = async (user: MfaUser) => {
  //   if (user.role !== 'business') {
  //     await generated.logout().catch(() => undefined);
  //     setChallenge(null);
  //     toast.error('기업 계정의 이메일과 비밀번호를 확인해주세요.');
  //     return;
  //   }
  //   router.replace(hrefOf('/dashboard'));
  // };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      toast.error('이메일과 비밀번호를 입력해주세요.');
      return;
    }
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      toast.error('이메일을 확인해주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await generated.login({ email: normalizedEmail, password });
      if (response.status !== 200) throw new Error('business login failed');
      // if ('mfaToken' in response.data) {
      //   if (response.data.user.role !== 'business') throw new Error('business login failed');
      //   setChallenge(response.data);
      //   return;
      // }
      if (response.data.user?.role !== 'business') {
        await generated.logout();
        throw new Error('business login failed');
      }
      await queryClient.invalidateQueries({ queryKey: generated.getGetMyAuthInfoQueryKey() });
      router.replace(hrefOf('/dashboard'));
    } catch {
      toast.error('기업 계정의 이메일과 비밀번호를 확인해주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Wrap>
      {BizGlobalStyles}
      <Card>
        <Header>
          <Logo size={31} />
          <Title>기업 로그인</Title>
        </Header>
        {/* {challenge ? (
          <MfaStep
            challenge={challenge}
            onAuthenticated={(user) => void enter(user)}
            onCancel={() => setChallenge(null)}
          />
        ) : ( */}
        <Form onSubmit={onSubmit} noValidate>
          <Field>
            <Label htmlFor="biz-email">이메일</Label>
            <Input
              id="biz-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Field>
            <Label htmlFor="biz-password">비밀번호</Label>
            <Input
              id="biz-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <SubmitButton type="submit" disabled={submitting}>
            {submitting ? '로그인 중...' : '로그인'}
          </SubmitButton>
        </Form>
        {/* )} */}
        <SocialSection aria-label="소셜 로그인">
          <Divider>또는</Divider>
          {SOCIAL_PROVIDERS.map((provider) => (
            <SocialButton
              key={provider}
              type="button"
              provider={provider}
              onClick={() => startSocialLogin(provider)}
            >
              <Icon {...SOCIAL_ICONS[provider]} />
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
  padding: '80px 120px',
  background: c.white,
  [mobile]: { padding: '40px 16px' },
});
const Card = styled.div({
  width: '100%',
  maxWidth: 426,
  display: 'flex',
  flexDirection: 'column',
  gap: 36,
});
const Header = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 24,
});
const Title = styled.h1({ margin: 0, ...textStyle.h2_2, color: c.gray900 });
const Form = styled.form({ display: 'flex', flexDirection: 'column', gap: 24 });
const Field = styled.div({ display: 'flex', flexDirection: 'column', gap: 10 });
const Label = styled.label({ ...textStyle.mBodyText, color: c.gray900 });
const Input = styled.input({
  height: 44,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  padding: '0 14px',
  ...textStyle.mListText,
  color: c.gray900,
  '&:focus': { outline: 'none', boxShadow: s.focus },
});
const SubmitButton = styled(PrimaryButton)({ height: 44, ...textStyle.mFeatureTitle });
const SocialSection = styled.section({ display: 'flex', flexDirection: 'column', gap: 8 });
const Divider = styled.p({
  margin: '0 0 4px',
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  ...textStyle.mInfoText,
  color: c.gray500,
  '&::before, &::after': { content: '""', flex: 1, height: 1, background: c.gray200 },
});
// 제공자 브랜드 색은 일반 로그인(AuthPages) 버튼과 같다.
const SocialButton = styled('button', { shouldForwardProp: (prop) => prop !== 'provider' })<{
  provider: SocialProvider;
}>(({ provider }) => ({
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  gap: 12,
  height: 44,
  borderRadius: 8,
  ...textStyle.mListText,
  background: provider === 'Kakao' ? '#fee500' : provider === 'Naver' ? '#06be34' : c.white,
  color: provider === 'Naver' ? c.white : c.gray900,
  border: provider === 'Google' ? `0.5px solid ${c.gray200}` : 0,
}));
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
