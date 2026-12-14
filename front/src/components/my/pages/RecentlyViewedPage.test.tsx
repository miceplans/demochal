import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generated } from '@semochal/api-client';
import { RecentlyViewedPage } from './RecentlyViewedPage';

vi.mock('@/components/common/UserShell', () => ({
  MyShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/contests/ResponsiveContestCard', () => ({
  ResponsiveContestCard: ({ contest }: { contest: { id: string; title: string } }) => (
    <article data-testid="contest-card">{contest.title}</article>
  ),
}));
vi.mock('@semochal/api-client', () => ({
  generated: { useListRecentlyViewedChallenges: vi.fn() },
}));

const item = (id: string) => ({
  id,
  title: `공모전 ${id}`,
  category: '기획',
  endDate: new Date(Date.now() + 5 * 86_400_000).toISOString(),
});

describe('RecentlyViewedPage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('서버가 준 최근 본 순서대로 카드를 보여주고 매 진입마다 다시 조회한다', () => {
    vi.mocked(generated.useListRecentlyViewedChallenges).mockReturnValue({
      data: { status: 200, data: { items: [item('b'), item('a')] } },
      isPending: false,
      isError: false,
    } as never);

    render(<RecentlyViewedPage />);

    expect(screen.getAllByTestId('contest-card').map((card) => card.textContent)).toEqual([
      '공모전 b',
      '공모전 a',
    ]);
    expect(generated.useListRecentlyViewedChallenges).toHaveBeenCalledWith(
      { limit: 20 },
      { query: { staleTime: 0 } },
    );
  });

  it('이력이 없으면 빈 안내를 보여준다', () => {
    vi.mocked(generated.useListRecentlyViewedChallenges).mockReturnValue({
      data: { status: 200, data: { items: [] } },
      isPending: false,
      isError: false,
    } as never);

    render(<RecentlyViewedPage />);

    expect(screen.getByText('최근 본 공모전이 없어요.')).toBeTruthy();
    expect(screen.queryByTestId('contest-card')).toBeNull();
  });
});
