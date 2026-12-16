import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { generated } from '@semochal/api-client';
import { PASS_RATE_EXPLORE_HREF, RecommendedContests } from './PeopleRecommendations';

vi.mock('@/components/contests/ResponsiveContestCard', () => ({
  ResponsiveContestCard: ({ contest }: { contest: { title: string } }) => (
    <article data-testid="contest-card">{contest.title}</article>
  ),
}));
vi.mock('@/components/ui/ScrollRail', () => ({
  ScrollRail: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@semochal/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@semochal/api-client')>()),
  generated: { useListChallenges: vi.fn() },
}));

afterEach(cleanup);

it('합격확률순 공모전을 홈 인기 섹션처럼 5개씩 넘겨 보고 더보기로 이동한다', async () => {
  const items = Array.from({ length: 12 }, (_, i) => ({
    id: `p${i + 1}`,
    title: `공모전 p${i + 1}`,
  }));
  vi.mocked(generated.useListChallenges).mockReturnValue({
    data: { status: 200, data: { items } },
    isPending: false,
  } as never);
  render(<RecommendedContests />);

  expect(generated.useListChallenges).toHaveBeenCalledWith({
    sort: 'passRate',
    includeClosed: false,
    limit: 12,
  });
  const section = screen.getByRole('region', { name: '합격확률이 높아요!' });
  expect(
    within(section)
      .getByRole('link', { name: /더보기/ })
      .getAttribute('href'),
  ).toBe(PASS_RATE_EXPLORE_HREF);
  // 데스크톱 그리드 5장 + 모바일 레일 12장.
  expect(within(section).getAllByTestId('contest-card')).toHaveLength(17);
  expect(within(section).getAllByText('공모전 p6')).toHaveLength(1);
  await userEvent.click(within(section).getByRole('button', { name: '다음 합격확률 높은 공모전' }));
  expect(within(section).getAllByText('공모전 p6')).toHaveLength(2);
});

it('결과가 없으면 섹션을 숨긴다', () => {
  vi.mocked(generated.useListChallenges).mockReturnValue({
    data: { status: 200, data: { items: [] } },
    isPending: false,
  } as never);
  const { container } = render(<RecommendedContests />);
  expect(container.innerHTML).toBe('');
});
