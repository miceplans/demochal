'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter, useSelectedLayoutSegment } from 'next/navigation';
import { needsOnboarding, needsTermsAgreement, useAuth } from '@/features/auth/AuthProvider';

const ONBOARDING_PATH = '/onboarding/activity';
const AGREEMENTS_PATH = '/onboarding/agreements';
// 인증·온보딩 자체와 약관/안내 페이지는 동의·설문 전에도 볼 수 있어야 한다.
const EXEMPT_PREFIXES = [
  '/onboarding',
  '/login',
  '/auth',
  '/terms',
  '/privacy',
  '/privacy-consent',
  '/marketing-consent',
  '/application-consent',
  '/refund-policy',
  '/youth',
];
// 기업 화면(app/biz)은 자체 가입 흐름에서 약관을 받는다. biz 호스트에서는 프록시 rewrite 때문에
// pathname이 /signup처럼 /biz 없이 보이므로 경로가 아니라 라우트 세그먼트로 판별한다.
const BIZ_SEGMENT = 'biz';

function isExempt(pathname: string | null): boolean {
  if (!pathname) return true;
  return EXEMPT_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * 필수 약관에 동의하지 않은 일반 회원은 약관 동의 화면으로, 온보딩 설문을 마치지 않은 회원은
 * 설문 화면으로 보낸다. 서버의 termsAgreements(needsTermsAgreement)와
 * onboardingSurvey(null = 미완료, needsOnboarding)가 기준이며, 기업·관리자 계정과
 * 비로그인 방문자는 건드리지 않는다.
 */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const segment = useSelectedLayoutSegment();
  const { user, isFetching } = useAuth();
  // 설문 직후엔 캐시가 아직 onboardingSurvey: null이라, 무효화 refetch가 끝나기 전엔 판단하지 않는다.
  const target =
    segment === BIZ_SEGMENT || isExempt(pathname) || isFetching
      ? null
      : needsTermsAgreement(user)
        ? AGREEMENTS_PATH
        : needsOnboarding(user)
          ? ONBOARDING_PATH
          : null;
  const redirect = target !== null;

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  // 미완료가 확정되면 이동하는 동안 대상 페이지 내용을 보여주지 않는다.
  if (redirect) return null;
  return <>{children}</>;
}
