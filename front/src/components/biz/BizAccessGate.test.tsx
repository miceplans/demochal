import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BizNavProvider } from './BizShell';
import { BizAccessGate } from './BizAccessGate';

const mocks = vi.hoisted(() => ({
  auth: undefined as { status: number; data: { role: string } } | undefined,
  isLoading: false,
  error: undefined as { status: number } | undefined,
  replace: vi.fn(),
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
  usePathname: () => '/biz/postings/new',
}));

vi.mock('@/features/auth/AuthProvider', () => import('@/test/auth-mock'));
vi.mock('@semochal/api-client', () => ({
  generated: {
    useGetMyAuthInfo: () => ({
      data: mocks.auth,
      isLoading: mocks.isLoading,
      error: mocks.error,
    }),
  },
}));

function renderGate() {
  return render(
    <BizNavProvider base="/biz">
      <BizAccessGate>
        <div>콘솔 콘텐츠</div>
      </BizAccessGate>
    </BizNavProvider>,
  );
}

describe('BizAccessGate', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = undefined;
    mocks.isLoading = false;
    mocks.error = undefined;
  });

  it.each([
    ['비로그인', undefined, undefined],
    ['일반 회원', { status: 200, data: { role: 'user' } }, undefined],
    ['인증 확인 실패', undefined, { status: 500 }],
  ])('%s이면 선택 화면 없이 바로 기업 로그인으로 보낸다', (_label, auth, error) => {
    mocks.auth = auth;
    mocks.error = error;
    renderGate();

    expect(mocks.replace).toHaveBeenCalledWith('/biz/login');
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText('콘솔 콘텐츠')).toBeNull();
  });

  it('renders children for a business session', () => {
    mocks.auth = { status: 200, data: { role: 'business' } };
    renderGate();

    expect(screen.getByText('콘솔 콘텐츠')).not.toBeNull();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('renders the loading view while auth is being checked', () => {
    mocks.isLoading = true;
    const { container } = renderGate();

    expect(container.querySelector('[aria-busy]')).not.toBeNull();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(screen.queryByText('콘솔 콘텐츠')).toBeNull();
  });
});
