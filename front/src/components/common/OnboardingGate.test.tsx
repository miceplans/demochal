import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generated } from '@semochal/api-client';
import { OnboardingGate } from './OnboardingGate';

const replace = vi.fn();
const AGREED = {
  terms: '2026-12-02T00:00:00.000Z',
  privacy: '2026-12-02T00:00:00.000Z',
  age14: '2026-12-02T00:00:00.000Z',
};
let pathname = '/';
let segment: string | null = null;

vi.mock('@/features/auth/AuthProvider', () => import('@/test/auth-mock'));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => pathname,
  useSelectedLayoutSegment: () => segment,
}));

vi.mock('@semochal/api-client', () => ({
  generated: { useGetMyAuthInfo: vi.fn() },
}));

function mockMe(data: Record<string, unknown> | null, isFetching = false) {
  vi.mocked(generated.useGetMyAuthInfo).mockReturnValue({
    data: data ? { status: 200, data } : undefined,
    isFetching,
  } as never);
}

describe('OnboardingGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pathname = '/';
    segment = null;
  });

  afterEach(() => cleanup());

  it('필수 약관에 동의하지 않은 일반 회원은 설문보다 먼저 약관 동의로 보낸다', () => {
    mockMe({ role: 'user', onboardingSurvey: null, termsAgreements: { terms: 'now' } });
    render(<OnboardingGate>내용</OnboardingGate>);
    expect(replace).toHaveBeenCalledWith('/onboarding/agreements');
    expect(screen.queryByText('내용')).toBeNull();
  });

  it('새 동의 문서 페이지는 동의 전에도 볼 수 있다', () => {
    pathname = '/privacy-consent';
    mockMe({ role: 'user', onboardingSurvey: null, termsAgreements: null });
    render(<OnboardingGate>내용</OnboardingGate>);
    expect(replace).not.toHaveBeenCalled();
  });

  it('설문을 마치지 않은 일반 회원은 온보딩으로 보낸다', () => {
    mockMe({ role: 'user', onboardingSurvey: null, termsAgreements: AGREED });
    render(<OnboardingGate>내용</OnboardingGate>);
    expect(replace).toHaveBeenCalledWith('/onboarding/activity');
    expect(screen.queryByText('내용')).toBeNull();
  });

  it('내 정보를 다시 불러오는 중에는 보내지 않는다(설문 직후 되튕김 방지)', () => {
    mockMe({ role: 'user', onboardingSurvey: null }, true);
    render(<OnboardingGate>내용</OnboardingGate>);
    expect(replace).not.toHaveBeenCalled();
  });

  it('설문을 마친 회원은 그대로 둔다', () => {
    mockMe({ role: 'user', onboardingSurvey: { activity: [] }, termsAgreements: AGREED });
    render(<OnboardingGate>내용</OnboardingGate>);
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByText('내용')).toBeTruthy();
  });

  it('기업·관리자 계정과 비로그인 방문자는 보내지 않는다', () => {
    mockMe({ role: 'business', onboardingSurvey: null });
    render(<OnboardingGate>내용</OnboardingGate>);
    mockMe({ role: 'admin', onboardingSurvey: null });
    render(<OnboardingGate>내용</OnboardingGate>);
    mockMe(null);
    render(<OnboardingGate>내용</OnboardingGate>);
    expect(replace).not.toHaveBeenCalled();
  });

  it('온보딩·로그인 경로에서는 보내지 않는다', () => {
    mockMe({ role: 'user', onboardingSurvey: null });
    pathname = '/onboarding/interests';
    render(<OnboardingGate>내용</OnboardingGate>);
    expect(replace).not.toHaveBeenCalled();
  });

  it.each(['/biz/signup', '/signup', '/dashboard'])(
    'biz 화면(%s)에서는 호스트와 상관없이 보내지 않는다',
    (path) => {
      // biz 호스트는 프록시가 /signup을 app/biz/signup으로 rewrite해 pathname에 /biz가 없다.
      mockMe({ role: 'user', onboardingSurvey: null, termsAgreements: null });
      pathname = path;
      segment = 'biz';
      render(<OnboardingGate>내용</OnboardingGate>);
      expect(replace).not.toHaveBeenCalled();
      expect(screen.getByText('내용')).toBeTruthy();
    },
  );
});
