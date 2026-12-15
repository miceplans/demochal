import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@emotion/react';
import { theme } from '@/styles/theme';
import { RecentViewedMenuPanel } from './RecentViewedMenuPanel';

const mocks = vi.hoisted(() => ({
  status: 'authenticated',
  query: { data: undefined as unknown, isPending: false, isError: false },
}));

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ status: mocks.status }) }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@semochal/api-client', () => ({
  generated: { useListRecentlyViewedChallenges: () => mocks.query },
}));
vi.mock('@/components/contests/challenge-to-contest', () => ({
  challengeToContest: (challenge: { id: string; title: string }) => ({
    id: challenge.id,
    title: challenge.title,
  }),
}));
vi.mock('@/components/contests/ContestCard', () => ({
  ContestCard: ({ contest, href }: { contest: { title: string }; href: string }) => (
    <a href={href} data-testid="recent-card">
      {contest.title}
    </a>
  ),
}));

const renderPanel = (onNavigate = vi.fn()) => {
  render(
    <ThemeProvider theme={theme}>
      <RecentViewedMenuPanel onNavigate={onNavigate} />
    </ThemeProvider>,
  );
  return onNavigate;
};

describe('RecentViewedMenuPanel', () => {
  afterEach(cleanup);

  it('최근 본 공모전 카드를 보여 주고 카드를 누르면 메뉴를 닫는다', () => {
    mocks.status = 'authenticated';
    mocks.query = {
      data: {
        status: 200,
        data: {
          items: [
            { id: 'a', title: '공모전 A' },
            { id: 'b', title: '공모전 B' },
          ],
        },
      },
      isPending: false,
      isError: false,
    };
    const onNavigate = renderPanel();
    expect(screen.getAllByTestId('recent-card')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /전체 보기/ }).getAttribute('href')).toBe('/my/recent');
    fireEvent.click(screen.getByText('공모전 A'));
    expect(onNavigate).toHaveBeenCalled();
  });

  it('본 공모전이 없으면 빈 안내를 보여 준다', () => {
    mocks.status = 'authenticated';
    mocks.query = { data: { status: 200, data: { items: [] } }, isPending: false, isError: false };
    renderPanel();
    expect(screen.getByText('최근 본 공모전이 없어요.')).toBeTruthy();
  });

  it('비로그인이면 조회 없이 로그인 안내를 보여 준다', () => {
    mocks.status = 'unauthenticated';
    renderPanel();
    expect(screen.getByRole('button', { name: '로그인' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /전체 보기/ })).toBeNull();
  });
});
