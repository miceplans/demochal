import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@emotion/react';
import { generated } from '@semochal/api-client';
import { theme as appTheme } from '@/styles/theme';
import { CategoryIconNav } from './CategoryIconNav';
import { ChallengeListPage } from './ChallengeListPage';
import { CHALLENGE_THEMES, findTheme } from './challenge-themes';
import {
  initialExploreChallengeParams,
  popularTopParams,
} from '@/components/contests/explore-queries';
import { useUserStore } from '@/stores/useUserStore';

// #1372 공모전 분야 12개(순서 포함).
const FIELD_CATEGORIES = [
  'IT/과학',
  '기획/아이디어',
  '창업/취업',
  '광고/마케팅',
  '미디어/콘텐츠',
  '디자인/예술',
  '문학/학술',
  '스포츠/e-스포츠',
  '생활/사회',
  '글로벌/어린이',
  '대외활동',
  '강연/교육',
];

const { replace, push } = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, push }) }));
vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/ui/ScrollRail', () => ({
  ScrollRail: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/contests/ResponsiveContestCard', () => ({
  ResponsiveContestCard: ({ contest }: { contest: { title: string } }) => (
    <article data-testid="contest-card">{contest.title}</article>
  ),
}));
vi.mock('@/features/bookmarks/useBookmarks', () => ({
  isBookmarkableId: () => true,
  useBookmarks: () => ({ bookmarks: [], toggleBookmark: vi.fn(), isToggling: false }),
}));
vi.mock('@semochal/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@semochal/api-client')>()),
  generated: {
    useListChallenges: vi.fn(),
    useListExploreAds: vi.fn(),
    recordAdImpression: vi.fn(async () => ({})),
    recordAdClick: vi.fn(async () => ({})),
  },
}));

const now = Date.parse('2026-12-10T00:00:00Z');
const items = (count: number, prefix: string) =>
  Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${index}`,
    title: `${prefix} ${index}`,
    category: '디자인,미술',
    endDate: '2026-12-20T00:00:00Z',
  }));
const lastListParams = () =>
  vi
    .mocked(generated.useListChallenges)
    .mock.calls.map(([params]) => params)
    .filter((params) => params?.sort !== 'popular')
    .at(-1);

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.mocked(generated.useListExploreAds).mockReturnValue({ data: undefined } as never);
  vi.mocked(generated.useListChallenges).mockImplementation(((params: { sort?: string }) => ({
    isPending: false,
    isSuccess: true,
    data: {
      data:
        params.sort === 'popular'
          ? { items: items(10, '인기') }
          : { items: items(16, '목록'), total: 40 },
    },
  })) as never);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('CategoryIconNav', () => {
  it('links every icon to its category page', () => {
    render(<CategoryIconNav />);
    expect(screen.getAllByRole('link')).toHaveLength(12);
    expect(screen.getByRole('link', { name: '디자인/예술' }).getAttribute('href')).toBe(
      '/categories/design',
    );
  });
});

describe('ChallengeListPage', () => {
  const design = findTheme('design')!;

  it('shows the ranked top 10 and the full list, using the server prefetch params', () => {
    render(
      <ThemeProvider theme={appTheme}>
        <ChallengeListPage theme={design} renderedAt={now} />
      </ThemeProvider>,
    );
    expect(screen.getByRole('heading', { name: '디자인/예술 인기 TOP 10' })).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
    expect(screen.getAllByTestId('contest-card')).toHaveLength(16);
    expect(screen.getByText('전체 40개')).toBeTruthy();
    expect(generated.useListChallenges).toHaveBeenCalledWith(popularTopParams('design'));
    expect(generated.useListChallenges).toHaveBeenCalledWith(
      initialExploreChallengeParams(undefined, 'design'),
    );
  });

  it('puts the ad in the last cell of the first row, only on the unfiltered /explore first page', () => {
    vi.mocked(generated.useListExploreAds).mockReturnValue({
      data: {
        status: 200,
        data: [{ adId: 'ad-1', challenge: { ...items(1, '목록')[0], title: '광고 공모전' } }],
      },
    } as never);
    const renderList = (props: Partial<Parameters<typeof ChallengeListPage>[0]> = {}) =>
      render(
        <ThemeProvider theme={appTheme}>
          <ChallengeListPage renderedAt={now} {...props} />
        </ThemeProvider>,
      );
    const titles = () => screen.getAllByTestId('contest-card').map((card) => card.textContent);

    renderList();
    expect(titles().slice(0, 5)).toEqual(['목록 1', '목록 2', '목록 3', '광고 공모전', '목록 4']);
    expect(titles()).not.toContain('목록 0');
    expect(screen.getByText('광고')).toBeTruthy();
    cleanup();

    for (const props of [{ theme: design }, { initialPage: 2 }, { initialCategory: 'IT/과학' }]) {
      renderList(props);
      expect(titles()).not.toContain('광고 공모전');
      cleanup();
    }
  });

  it('narrows the list by subcategory and returns to the first page', () => {
    render(
      <ThemeProvider theme={appTheme}>
        <ChallengeListPage theme={design} renderedAt={now} />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: '예술' }));
    fireEvent.click(screen.getByRole('button', { name: '2페이지' }));
    expect(lastListParams()).toMatchObject({ theme: 'design', topic: '예술', page: 2 });
    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    expect(lastListParams()).toEqual(initialExploreChallengeParams(undefined, 'design'));
  });

  it('links each page of the unfiltered list to its own URL for crawlers', () => {
    render(
      <ThemeProvider theme={appTheme}>
        <ChallengeListPage theme={design} renderedAt={now} initialPage={2} />
      </ThemeProvider>,
    );
    expect(lastListParams()).toEqual(initialExploreChallengeParams(undefined, 'design', 2));
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(href('1페이지')).toBe('/categories/design');
    expect(href('2페이지')).toBe('/categories/design?page=2');
    expect(href('이전 페이지')).toBe('/categories/design');
    expect(screen.getByRole('link', { name: '2페이지' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: '다음 페이지' }).hasAttribute('disabled')).toBe(true);
  });

  it('drops the URL page when a filter is turned on', () => {
    render(
      <ThemeProvider theme={appTheme}>
        <ChallengeListPage theme={design} renderedAt={now} initialPage={2} />
      </ThemeProvider>,
    );
    expect(replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '예술' }));
    expect(lastListParams()?.page).toBe(1);
    // 주소의 ?page=를 지워 필터 해제 후 옛 페이지로 튀지 않게 한다.
    expect(replace).toHaveBeenCalledWith('/categories/design', { scroll: false });
  });

  it('filters every challenge on the explore page by multiple categories', () => {
    render(
      <ThemeProvider theme={appTheme}>
        <ChallengeListPage renderedAt={now} initialCategory="디자인/예술" />
      </ThemeProvider>,
    );
    expect(screen.getByRole('heading', { name: '인기 TOP 10' })).toBeTruthy();
    expect(lastListParams()).toEqual(initialExploreChallengeParams('디자인/예술'));
    const fields = screen.getByRole('group', { name: '분야' });
    expect(
      within(fields)
        .getAllByRole('button')
        .map((chip) => chip.textContent),
    ).toEqual(FIELD_CATEGORIES);
    fireEvent.click(within(fields).getByRole('button', { name: '스포츠/e-스포츠' }));
    fireEvent.click(screen.getByRole('button', { name: '대기업' }));
    expect(lastListParams()).toMatchObject({
      category: '디자인/예술,스포츠/e-스포츠',
      organizerType: '대기업',
    });
    fireEvent.click(screen.getByRole('button', { name: '초기화' }));
    expect(lastListParams()).toEqual(initialExploreChallengeParams());
  });

  it('searches with the URL query and hides the ranking', () => {
    render(
      <ThemeProvider theme={appTheme}>
        <ChallengeListPage renderedAt={now} initialQuery="부트캠프" />
      </ThemeProvider>,
    );
    expect(lastListParams()?.q).toBe('부트캠프');
    expect(screen.queryByRole('heading', { name: '인기 TOP 10' })).toBeNull();
    act(() => useUserStore.getState().setQuery(''));
  });

  it('shows 전체 plus each "/"-separated topic in the side box', () => {
    for (const challengeTheme of CHALLENGE_THEMES) {
      render(
        <ThemeProvider theme={appTheme}>
          <ChallengeListPage theme={challengeTheme} renderedAt={now} />
        </ThemeProvider>,
      );
      const { label } = challengeTheme;
      expect(
        within(screen.getByRole('group', { name: '세부 주제' }))
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(['전체', ...(label.includes('/') ? label.split('/') : [])]);
      cleanup();
    }
  });

  it('filters the list from the search input inside the filter box and resets to page 1', () => {
    render(
      <ThemeProvider theme={appTheme}>
        <ChallengeListPage renderedAt={now} initialPage={2} />
      </ThemeProvider>,
    );
    expect(lastListParams()?.page).toBe(2);

    const input = screen.getByRole('searchbox', { name: '필터 내 공모전 검색' });
    fireEvent.change(input, { target: { value: '서포터즈' } });

    // 헤더 검색창(스토어 검색어)은 건드리지 않는다.
    expect(useUserStore.getState().query).toBe('');
    expect(lastListParams()).toMatchObject({ q: '서포터즈', page: 1 });

    // 이후 헤더에서 검색하면 헤더 검색어가 적용되고 필터 검색칸은 비워진다.
    act(() => useUserStore.getState().setQuery('부트캠프'));
    expect(lastListParams()?.q).toBe('부트캠프');
    expect((input as HTMLInputElement).value).toBe('');
    act(() => useUserStore.getState().setQuery(''));

    // 헤더 검색어를 다시 지워도 이전 필터 검색어가 되살아나지 않는다.
    expect((input as HTMLInputElement).value).toBe('');
    expect(lastListParams()?.q).toBeUndefined();
  });

  it('searches only within the theme from the filter search and stays on the page', () => {
    act(() => useUserStore.getState().setQuery('헤더 검색어'));
    render(
      <ThemeProvider theme={appTheme}>
        <ChallengeListPage theme={design} renderedAt={now} />
      </ThemeProvider>,
    );
    const input = screen.getByRole('searchbox', { name: '필터 내 공모전 검색' });
    expect((input as HTMLInputElement).value).toBe('');
    fireEvent.change(input, { target: { value: '특강' } });
    fireEvent.submit(input.closest('form')!);
    expect(lastListParams()).toMatchObject({ theme: 'design', q: '특강', page: 1 });
    expect(useUserStore.getState().query).toBe('헤더 검색어');
    expect(push).not.toHaveBeenCalled();
    act(() => useUserStore.getState().setQuery(''));
  });
});
