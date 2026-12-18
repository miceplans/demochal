import { ThemeProvider } from '@emotion/react';
import {
  act,
  within,
  cleanup,
  fireEvent,
  render as renderRaw,
  screen,
} from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { BizPostingsPage } from './BizPostingsPage';

const mocks = vi.hoisted(() => ({
  hasPosting: true,
  postingsPending: false,
  paging: {} as Record<string, boolean>,
  fetchNextPage: vi.fn(),
  hrefOf: vi.fn((path: string) => `/biz${path}`),
}));

let triggerIntersect = () => {};
vi.stubGlobal(
  'IntersectionObserver',
  class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      triggerIntersect = () => callback([{ isIntersecting: true }]);
    }
    observe() {}
    disconnect() {
      triggerIntersect = () => {};
    }
  },
);
const render = (ui: ReactElement) =>
  renderRaw(ui, {
    wrapper: ({ children }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>,
  });
vi.mock('@semochal/api-client', () => ({
  generated: {
    useListMyChallengesInfinite: () => ({
      ...mocks.paging,
      fetchNextPage: mocks.fetchNextPage,
      data:
        mocks.postingsPending || !mocks.hasPosting
          ? undefined
          : {
              pages: [
                {
                  status: 200,
                  data: {
                    items: [
                      {
                        id: 'ch-1',
                        title: '해커톤',
                        organizer: '세모챌',
                        startDate: new Date(Date.now() - 86_400_000).toISOString(),
                        endDate: new Date(Date.now() + 86_400_000).toISOString(),
                        thumbnailUrl: '/thumb.jpg',
                        host: '주최사',
                        prizeAmount: 500,
                        price: 0,
                        homepageUrl: 'https://example.com/',
                        recruitUrl: 'javascript:void(0)',
                        posterUrl: '/poster.jpg',
                      },
                      {
                        id: 'ch-2',
                        title: '디자인',
                        organizer: '세모챌',
                        startDate: '2025-01-01',
                        endDate: '2025-02-01',
                      },
                    ],
                  },
                },
              ],
            },
      isPending: mocks.postingsPending,
      isError: false,
    }),
  },
}));
vi.mock('@/components/biz/BizShell', () => ({
  BizContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BizLink: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={mocks.hrefOf(href)}>{children}</a>
  ),
  OutlineButton: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  PrimaryButton: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button {...props}>{children}</button>
  ),
  SectionHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SectionTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  useBizHref: () => mocks.hrefOf,
}));

describe('BizPostingsPage 지원자 관리 진입점', () => {
  afterEach(() => {
    cleanup();
    mocks.hasPosting = true;
    mocks.postingsPending = false;
    mocks.hrefOf.mockClear();
    mocks.paging = {};
    mocks.fetchNextPage.mockReset();
  });

  it('목록 끝에 닿으면 다음 공고를 이어서 불러온다', () => {
    mocks.paging = { hasNextPage: true };
    render(<BizPostingsPage />);
    expect(
      within(screen.getByRole('region', { name: '운영중인 공고' })).getByText('1+'),
    ).toBeTruthy();
    act(() => triggerIntersect());
    expect(mocks.fetchNextPage).toHaveBeenCalledOnce();
  });

  it('다음 공고를 불러오지 못하면 목록을 유지하고 다시 시도할 수 있다', () => {
    mocks.paging = { hasNextPage: true, isFetchNextPageError: true };
    render(<BizPostingsPage />);
    act(() => triggerIntersect());
    expect(mocks.fetchNextPage).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: '내가 게시한 공고' })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('alert')).getByText('다시 시도'));
    expect(mocks.fetchNextPage).toHaveBeenCalledOnce();
  });

  it('접수 시작을 지나면 분류와 남은 일수가 함께 갱신된다', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2024-12-31T23:59:30Z'));
      render(<BizPostingsPage />);
      expect(
        within(screen.getByRole('region', { name: '오픈 예정 공고' })).getByText('디자인'),
      ).toBeTruthy();
      act(() => vi.advanceTimersByTime(60000));
      const open = within(screen.getByRole('region', { name: '운영중인 공고' }));
      expect(open.getByText('디자인')).toBeTruthy();
      expect(open.getByText('D-31')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
  it('공고 목록 로딩 중에는 텍스트 대신 카드 형태 스켈레톤을 보여준다', () => {
    mocks.postingsPending = true;
    render(<BizPostingsPage />);
    const status = screen.getByRole('status', { name: '공고를 불러오는 중입니다' });
    expect(status.querySelectorAll('[data-skeleton-card]')).toHaveLength(3);
    // 기존 텍스트 스피너 문구(마침표 포함)는 목록 로딩에서 제거됐다.
    expect(screen.queryByText('공고를 불러오는 중입니다.')).toBeNull();
    expect(screen.queryByRole('region', { name: '등록 공고 없음' })).toBeNull();
  });

  it('공고가 있으면 섹션 헤더의 지원자 관리가 /applications 링크로 렌더된다', () => {
    render(<BizPostingsPage />);
    expect(screen.getByRole('link', { name: '지원자 관리' }).getAttribute('href')).toBe(
      '/biz/applications',
    );
    expect(mocks.hrefOf).toHaveBeenCalledWith('/applications');
  });

  it('공고가 없어도 빈 상태의 지원자 관리가 /applications 링크로 렌더된다', () => {
    mocks.hasPosting = false;
    render(<BizPostingsPage />);
    expect(screen.getByRole('region', { name: '등록 공고 없음' })).toBeTruthy();
    expect(screen.getByText('등록된 공고가 없습니다.')).toBeTruthy();
    expect(screen.getByRole('link', { name: '지원자 관리' }).getAttribute('href')).toBe(
      '/biz/applications',
    );
    expect(screen.getByRole('button', { name: '챌린지 추가' })).toBeTruthy();
    expect(mocks.hrefOf).toHaveBeenCalledWith('/applications');
  });

  it('통계 없이 목록만 보여주고 카드를 누르면 공고 상세로 이동한다', () => {
    render(<BizPostingsPage />);
    expect(screen.queryByRole('combobox', { name: '통계 공고 선택' })).toBeNull();
    expect(screen.queryByRole('region', { name: '조회 및 북마크' })).toBeNull();
    expect(screen.getByRole('link', { name: /해커톤/ }).getAttribute('href')).toBe(
      '/biz/postings/ch-1',
    );
    expect(screen.getByRole('link', { name: /디자인/ }).getAttribute('href')).toBe(
      '/biz/postings/ch-2',
    );
  });
});
