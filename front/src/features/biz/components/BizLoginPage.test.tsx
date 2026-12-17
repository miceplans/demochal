import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, describe, expect, it, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { BizLoginPage } from './BizLoginPage';

const mocks = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@/components/biz/BizShell', () => ({
  BizGlobalStyles: null,
  Logo: () => <div />,
  useBizHref: () => (path: string) => `/biz${path}`,
}));
vi.mock('@/components/common/Toast', () => ({ useToast: () => ({ error: mocks.toastError }) }));

function renderLogin() {
  return render(<BizLoginPage />);
}

describe('BizLoginPage social login', () => {
  const originalLocation = window.location;
  let assign: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, origin: 'https://biz.example.com', search: '', assign },
    });
  });
  afterEach(() => {
    cleanup();
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('offers only social login without email and password fields', () => {
    renderLogin();

    expect(screen.queryByLabelText('이메일')).toBeNull();
    expect(screen.queryByLabelText('비밀번호')).toBeNull();
    expect(screen.queryByRole('button', { name: '로그인' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /계정으로 계속하기$/ })).toHaveLength(3);
  });

  it('starts OAuth with the biz signup as next and the current origin as the biz origin', async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole('button', { name: 'Kakao계정으로 계속하기' }));

    const url = new URL(String(assign.mock.calls[0]?.[0]), 'https://biz.example.com');
    expect(url.pathname).toMatch(/\/auth\/social\/kakao$/);
    expect(url.searchParams.get('next')).toBe('/biz/signup');
    expect(url.searchParams.get('bizOrigin')).toBe('https://biz.example.com');
  });

  it('tells the user when the social login came back with an error', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, search: '?error=kakao_login_failed', assign },
    });
    renderLogin();
    expect(mocks.toastError).toHaveBeenCalledWith(
      '소셜 로그인에 실패했어요.',
      '잠시 후 다시 시도해주세요.',
    );
  });
});
