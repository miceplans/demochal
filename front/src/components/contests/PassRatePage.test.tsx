import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { generated } from '@semochal/api-client';
import { useAuth } from '@/features/auth/AuthProvider';
import { PassRatePage } from './PassRatePage';

const loginRedirect = vi.hoisted(() => vi.fn());
vi.mock('@/components/auth/RequireAuth', () => ({ useLoginRedirect: () => loginRedirect }));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: vi.fn() }));
vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  Content: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/ui/ScrollRail', () => ({
  ScrollRail: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('./ResponsiveContestCard', () => ({
  ResponsiveContestCard: ({ contest }: { contest: { title: string } }) => (
    <article>{contest.title}</article>
  ),
}));
vi.mock('@semochal/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@semochal/api-client')>()),
  generated: { useListChallenges: vi.fn(), useGetInterests: vi.fn() },
}));

const mockList = (titles: string[], total: number) =>
  vi.mocked(generated.useListChallenges).mockReturnValue({
    data: { status: 200, data: { items: titles.map((title) => ({ id: title, title })), total } },
    isPending: false,
    isSuccess: true,
  } as never);
const mockAuth = (status: string, categories?: string[]) => {
  vi.mocked(useAuth).mockReturnValue({ status } as never);
  vi.mocked(generated.useGetInterests).mockReturnValue(
    (categories ? { isSuccess: true, data: { data: { categories } } } : {}) as never,
  );
};
const href = (element: HTMLElement) => element.getAttribute('href');

beforeEach(() => {
  mockAuth('unauthenticated');
  mockList(['공모전 A', '공모전 B'], 70);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('분야 안에서 합격확률순으로 조회하고 페이지 링크가 분야를 유지한다', () => {
  render(<PassRatePage theme="it" page={2} />);

  expect(generated.useListChallenges).toHaveBeenCalledWith({
    theme: 'it',
    sort: 'passRate',
    includeClosed: false,
    limit: 32,
    page: 2,
  });
  expect(screen.getAllByRole('article').map((card) => card.textContent)).toEqual([
    '공모전 A',
    '공모전 B',
  ]);
  const themes = within(screen.getByRole('navigation', { name: '분야' }));
  expect(themes.getByRole('link', { name: 'IT/과학' }).getAttribute('aria-current')).toBe('page');
  expect(href(themes.getByRole('link', { name: '전체' }))).toBe('/explore/pass-rate');
  // 분야를 바꾸면 1페이지로 돌아간다.
  expect(href(themes.getByRole('link', { name: '기획/아이디어' }))).toBe(
    '/explore/pass-rate?theme=planning-idea',
  );
  expect(href(screen.getByRole('link', { name: '이전 페이지' }))).toBe(
    '/explore/pass-rate?theme=it',
  );
  expect(href(screen.getByRole('link', { name: '다음 페이지' }))).toBe(
    '/explore/pass-rate?theme=it&page=3',
  );
});

it('비로그인이면 로그인 안내를 보여준다', async () => {
  render(<PassRatePage page={1} />);
  await userEvent.click(screen.getByRole('button', { name: '로그인' }));
  expect(loginRedirect).toHaveBeenCalledWith('action');
});

it('로그인 사용자에게 반영된 관심분야를 보여주고, 없으면 설정으로 안내한다', () => {
  mockAuth('authenticated', ['IT/과학']);
  const { unmount } = render(<PassRatePage page={1} />);
  expect(screen.getByText(/내 관심분야: IT\/과학/)).toBeTruthy();
  unmount();

  mockAuth('authenticated', []);
  render(<PassRatePage page={1} />);
  expect(href(screen.getByRole('link', { name: '관심분야 설정' }))).toBe('/my/interests');
});

it('조회에 실패하면 빈 목록 대신 오류를 알린다', () => {
  vi.mocked(generated.useListChallenges).mockReturnValue({ isError: true } as never);
  render(<PassRatePage page={1} />);
  expect(screen.getByText(/불러오지 못했어요/)).toBeTruthy();
});
