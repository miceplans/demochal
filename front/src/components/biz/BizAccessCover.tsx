'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { useBizHref } from './BizShell';
import { Button } from '@/components/common/Primitives';
import { useAuthGate } from '@/components/auth/RequireAuth';

// 기본 좌우 여백(24px)이면 130px 폭에서 '회원가입 하기'가 두 줄로 꺾인다.
const coverButtonStyle = {
  width: 130,
  paddingInline: 12,
  textAlign: 'center',
  whiteSpace: 'nowrap',
} as const;

export function BizAccessCover({ children }: { children: ReactNode }) {
  const hrefOf = useBizHref();
  // 접근 판단은 공통 useAuthGate, 비허용 시 보여주는 방식만 기업 콘솔 디자인 커버다.
  const { gate } = useAuthGate('business');

  if (gate === 'loading') {
    return <LoadingView aria-busy aria-label="접근 권한 확인 중" />;
  }

  if (gate !== 'allowed') {
    return (
      <Cover>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/SEMOBIZ.png" alt="SEMO.BIZ" style={{ height: 26, width: 'auto' }} />
        <CoverActions>
          <Link href={hrefOf('/login')}>
            <Button as="span" style={coverButtonStyle}>
              로그인
            </Button>
          </Link>
          <Link href={hrefOf('/signup')}>
            <Button tone="plain" as="span" style={coverButtonStyle}>
              회원가입 하기
            </Button>
          </Link>
        </CoverActions>
      </Cover>
    );
  }

  return <>{children}</>;
}

const Cover = styled.div({
  position: 'fixed',
  inset: 0,
  zIndex: 50,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 49,
  background: 'rgba(255,255,255,0.65)',
  backdropFilter: 'blur(3px)',
  WebkitBackdropFilter: 'blur(3px)',
});

const CoverActions = styled.div({
  display: 'flex',
  gap: 12,
});

const LoadingView = styled.div({
  position: 'fixed',
  inset: 0,
  zIndex: 50,
  background: '#ffffff',
});
