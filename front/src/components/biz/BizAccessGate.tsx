'use client';

import { useEffect, type ReactNode } from 'react';
import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { useAuthGate, useLoginRedirect } from '@/components/auth/RequireAuth';
import { useBizHref } from './BizShell';

/**
 * 콘솔은 기관 회원에게만 연다. 그 외(비로그인·일반 회원·인증 확인 실패)는 소셜 로그인 화면으로 보낸다.
 * 로그인 뒤에는 가입 화면이 기관 회원은 콘솔로, 아니면 기관 등록으로 이어 주므로 next를 붙이지 않는다.
 */
export function BizAccessGate({ children }: { children: ReactNode }) {
  const hrefOf = useBizHref();
  const { gate } = useAuthGate('business');
  const redirectToLogin = useLoginRedirect({ loginPath: hrefOf('/login'), withNext: false });
  const blocked = gate !== 'loading' && gate !== 'allowed';

  useEffect(() => {
    if (blocked) redirectToLogin('guard');
  }, [blocked, redirectToLogin]);

  if (gate !== 'allowed') {
    return <LoadingView aria-busy aria-label="접근 권한 확인 중" />;
  }
  return <>{children}</>;
}

const LoadingView = styled.div({
  position: 'fixed',
  inset: 0,
  zIndex: 50,
  background: c.white,
});
