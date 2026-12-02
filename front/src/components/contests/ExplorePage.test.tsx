import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState, type ReactNode } from 'react';
import { generated } from '@semochal/api-client';
import { ExplorePage } from './ExplorePage';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/common/Primitives', () => {
  const Passthrough = ({ children }: { children: ReactNode }) => <div>{children}</div>;
  return {
    Button: ({ children }: { children: ReactNode }) => <button>{children}</button>,
    DesktopOnly: Passthrough,
    MobileOnly: Passthrough,
    Select: () => <select />,
    Row: Passthrough,
    Heading: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
    EmptyState: () => <div data-testid="empty-state" />,
  };
});

vi.mock('@/components/ui/Dropdown', () => ({
  Dropdown: ({
    options,
    onChange,
    value,
    ...props
  }: {
    options: { value: string; label: string }[];
    onChange?: (value: string) => void;
    value?: string;
    'aria-label'?: string;
  }) => (
    <select
      aria-label={props['aria-label']}
      value={value}
      onChange={(event) => onChange?.(event.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));
vi.mock('@/components/ui/RangeSlider', () => ({ RangeSlider: () => <div /> }));
vi.mock('./ExploreFilters', () => ({
  Checkbox: ({ label }: { label: string }) => <label>{label}</label>,
  CheckFilter: () => <div />,
  FilterPopover: ({ label, children }: { label: string; children: ReactNode }) => {
    const [open, setOpen] = useState(false);
    return (
      <div>
        <button type="button" onClick={() => setOpen((v) => !v)}>
          {label}
        </button>
        {open && children}
      </div>
    );
  },
  ChipFilter: ({
    ariaLabel,
    options,
    selected,
    onToggle,
  }: {
    ariaLabel: string;
    options: string[];
    selected: string[];
    onToggle: (value: string) => void;
  }) => (
    <div role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={selected.includes(option)}
          onClick={() => onToggle(option)}
        >
          {option}
        </button>
      ))}
    </div>
  ),
  FilterGroup: ({ title, children }: { title: string; children: ReactNode }) => (
    <section>
      <h3>{title}</h3>
      {children}
    </section>
  ),
  toggleValue: (values: string[], value: string) => [...values, value],
}));
vi.mock('./ContestCard', () => ({
  ContestCard: ({ contest }: { contest: { title: string } }) => (
    <article data-testid="contest-card">{contest.title}</article>
  ),
  ContestGrid: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/teams/TeamCard', () => ({
  TeamCard: ({ team }: { team: { name: string } }) => (
    <article data-testid="team-card">{team.name}</article>
  ),
  TeamGrid: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@semochal/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@semochal/api-client')>();
  return {
    ...actual,
    generated: {
      useListChallenges: vi.fn(),
      useListTeams: vi.fn(),
      useGetChallenge: vi.fn(),
    },
  };
});

function setQueries({
  challengesPending = false,
  challengesSuccess = true,
  challengeItems = [],
  challengeTotal,
  teamsPending = false,
  teamsSuccess = true,
  teamItems = [],
}: {
  challengesPending?: boolean;
  challengesSuccess?: boolean;
  challengeItems?: unknown[];
  challengeTotal?: number;
  teamsPending?: boolean;
  teamsSuccess?: boolean;
  teamItems?: unknown[];
} = {}) {
  vi.mocked(generated.useListChallenges).mockReturnValue({
    isPending: challengesPending,
    isSuccess: challengesSuccess,
    data: { data: { items: challengeItems, nextCursor: null, total: challengeTotal } },
  } as never);
  vi.mocked(generated.useListTeams).mockReturnValue({
    isPending: teamsPending,
    isSuccess: teamsSuccess,
    data: { data: teamItems },
  } as never);
  vi.mocked(generated.useGetChallenge).mockReturnValue({
    isPending: false,
    data: undefined,
  } as never);
}

class IntersectionObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe('ExplorePage loading skeletons', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom에는 IntersectionObserver가 없어 필터 바 sentinel 훅이 실패한다.
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows team-shaped skeleton cards while team results are pending', () => {
    setQueries({ teamsPending: true, teamsSuccess: false });

    render(<ExplorePage teamMode />);

    const status = screen.getByRole('status', { name: '팀 모집글을 불러오는 중입니다' });
    expect(within(status).getAllByRole('article', { hidden: true })).toHaveLength(6);
    expect(screen.queryByTestId('empty-state')).toBeNull();
  });

  it('shows contest-shaped skeleton cards while contest results are pending', () => {
    setQueries({ challengesPending: true, challengesSuccess: false });

    render(<ExplorePage />);

    const status = screen.getByRole('status', { name: '공모전 목록을 불러오는 중입니다' });
    expect(within(status).getAllByRole('article', { hidden: true })).toHaveLength(12);
    expect(screen.queryByTestId('empty-state')).toBeNull();
  });

  it('replaces team skeletons with the empty state illustration on success', () => {
    setQueries({ teamsSuccess: true, teamItems: [] });

    render(<ExplorePage teamMode />);

    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByTestId('empty-state')).not.toBeNull();
  });

  it('replaces contest skeletons with the empty state illustration on success', () => {
    setQueries({ challengesSuccess: true, challengeItems: [] });

    render(<ExplorePage />);

    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByTestId('empty-state')).not.toBeNull();
  });
});

describe('ExplorePage category filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
    setQueries();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the new categories on desktop and mobile and filters challenges by the selected category', async () => {
    const { container } = render(<ExplorePage />);

    fireEvent.click(screen.getByRole('button', { name: '분야' }));
    const desktopCategoryGroup = screen.getByRole('group', { name: '분야' });
    const mobileCategorySelect =
      container.querySelector<HTMLSelectElement>('select[aria-label="분야"]');
    expect(mobileCategorySelect).not.toBeNull();
    for (const category of ['대외활동', '홍보', '강연/강의']) {
      expect(within(desktopCategoryGroup).getByRole('button', { name: category })).toBeTruthy();
      expect(
        Array.from(mobileCategorySelect!.options).some((option) => option.text === category),
      ).toBe(true);
    }

    fireEvent.click(within(desktopCategoryGroup).getByRole('button', { name: '대외활동' }));
    await waitFor(() => {
      const calls = vi.mocked(generated.useListChallenges).mock.calls;
      expect(calls.at(-1)?.[0]?.category).toBe('대외활동');
    });

    fireEvent.change(mobileCategorySelect!, { target: { value: '홍보' } });
    await waitFor(() => {
      const calls = vi.mocked(generated.useListChallenges).mock.calls;
      expect(calls.at(-1)?.[0]?.category).toBe('홍보');
    });
  });

  it('searches challenges with the initial query from the URL', async () => {
    render(<ExplorePage initialQuery="부트캠프" />);

    await waitFor(() => {
      const calls = vi.mocked(generated.useListChallenges).mock.calls;
      expect(calls.at(-1)?.[0]?.q).toBe('부트캠프');
    });
    useUserStore.getState().setQuery('');
  });
});

describe('ExplorePage pagination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
    // 페이지 이동 시 호출하는 window.scrollTo가 jsdom에서는 미구현이라 stub으로 대체한다.
    vi.stubGlobal('scrollTo', vi.fn());
    setQueries({ challengeTotal: 200 });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const pageButtonCount = () => {
    const nav = screen.getByRole('navigation', { name: '페이지 이동' });
    return within(nav)
      .getAllByRole('button')
      .filter((button) => /\d+페이지/.test(button.getAttribute('aria-label') ?? ''));
  };

  it('limits page number buttons to 5 and marks the current page', () => {
    render(<ExplorePage />);

    // 총 13페이지(200/16)지만 한 번에는 5개까지만 보인다.
    expect(pageButtonCount()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: '6페이지' })).toBeNull();
    expect(screen.getByRole('button', { name: '1페이지' }).getAttribute('aria-current')).toBe(
      'page',
    );
    // 현재 페이지가 아닌 버튼에는 aria-current가 없다.
    expect(screen.getByRole('button', { name: '2페이지' }).getAttribute('aria-current')).toBeNull();
    expect(
      (screen.getByRole('button', { name: '이전 페이지' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('moves the visible window when jumping with a page number button', () => {
    render(<ExplorePage />);

    fireEvent.click(screen.getByRole('button', { name: '5페이지' }));

    // 5페이지 중심 창(3~7)으로 이동 — 현재 페이지가 표시되고 창이 밀린다.
    expect(screen.getByRole('button', { name: '5페이지' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.queryByRole('button', { name: '3페이지' })).not.toBeNull();
    expect(screen.queryByRole('button', { name: '2페이지' })).toBeNull();
    expect(screen.queryByRole('button', { name: '8페이지' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '7페이지' }));

    expect(screen.getByRole('button', { name: '7페이지' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.queryByRole('button', { name: '1페이지' })).toBeNull();
    expect(pageButtonCount()).toHaveLength(5);
  });

  it('moves the visible window as the current page advances', () => {
    render(<ExplorePage />);

    for (let i = 0; i < 6; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }));
    }

    // 7페이지가 되면 창이 이동해 7페이지가 보이고 1페이지는 범위 밖으로 나간다.
    expect(screen.getByRole('button', { name: '7페이지' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.queryByRole('button', { name: '1페이지' })).toBeNull();
    expect(pageButtonCount()).toHaveLength(5);
  });

  it('disables the next button on the last page', () => {
    render(<ExplorePage />);

    for (let i = 0; i < 12; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }));
    }

    expect(
      (screen.getByRole('button', { name: '다음 페이지' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: '이전 페이지' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(screen.getByRole('button', { name: '13페이지' }).getAttribute('aria-current')).toBe(
      'page',
    );
    // 마지막 페이지의 창은 9~13에 붙는다.
    expect(screen.queryByRole('button', { name: '9페이지' })).not.toBeNull();
    expect(screen.queryByRole('button', { name: '8페이지' })).toBeNull();
  });

  it('resets to page 1 when a sort option changes', () => {
    render(<ExplorePage />);

    for (let i = 0; i < 10; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }));
    }
    expect(screen.queryByRole('button', { name: '1페이지' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '최신' }));

    // 필터·정렬이 바뀌면 저장된 페이지가 무시되고 1페이지 창으로 돌아간다.
    expect(screen.getByRole('button', { name: '1페이지' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.queryByRole('button', { name: '11페이지' })).toBeNull();
  });

  it('shows every page number when total pages are within the limit', () => {
    setQueries({ challengeTotal: 64 });
    render(<ExplorePage />);

    // 4페이지(64/16)는 창 없이 전체가 보인다.
    expect(pageButtonCount()).toHaveLength(4);
    expect(screen.queryByRole('button', { name: '5페이지' })).toBeNull();
    expect(screen.getByRole('button', { name: '4페이지' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('button', { name: '1페이지' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('shows exactly 5 page numbers when total is exactly divisible by page size', () => {
    setQueries({ challengeTotal: 80 });
    render(<ExplorePage />);

    // 5페이지(80/16) 딱 떨어지는 경계 — 전체 5개가 나란히 보인다.
    expect(pageButtonCount()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: '5페이지' })).not.toBeNull();
  });

  it('hides the pagination when there is only one page', () => {
    setQueries({ challengeTotal: 16 });
    render(<ExplorePage />);

    expect(screen.queryByRole('navigation', { name: '페이지 이동' })).toBeNull();
  });
});
