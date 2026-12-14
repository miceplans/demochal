import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@emotion/react';
import { theme } from '@/styles/theme';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountSettings } from './AccountSettings';

const mocks = vi.hoisted(() => ({
  me: { name: '홍길동', profilePrivate: false } as { name: string; profilePrivate?: boolean },
  mutate: vi.fn(),
  isPending: false,
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/components/common/UserShell', () => ({
  MyShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/features/auth/session', () => ({
  resetClientSession: vi.fn(),
  useLogout: () => vi.fn(),
}));
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ user: mocks.me }),
  invalidateAuth: vi.fn(),
}));
vi.mock('@semochal/api-client', () => ({
  generated: {
    withdrawAccount: vi.fn(),
    useUpdateMyProfile: () => ({ mutate: mocks.mutate, isPending: mocks.isPending }),
  },
}));

function renderPage() {
  return render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={new QueryClient()}>
        <AccountSettings />
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('AccountSettings 프로필 비공개', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.isPending = false;
  });

  it('현재 설정을 보여주고 토글하면 profilePrivate를 반대로 저장한다', async () => {
    mocks.me = { name: '홍길동', profilePrivate: false };
    renderPage();

    const toggle = screen.getByRole('switch', { name: '프로필 비공개' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    await userEvent.click(toggle);
    expect(mocks.mutate).toHaveBeenCalledWith({ data: { profilePrivate: true } });
  });

  it('비공개 사용자는 켜진 상태로 보이고 저장 중에는 다시 보내지 않는다', async () => {
    mocks.me = { name: '홍길동', profilePrivate: true };
    mocks.isPending = true;
    renderPage();

    const toggle = screen.getByRole('switch', { name: '프로필 비공개' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    await userEvent.click(toggle);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
});
