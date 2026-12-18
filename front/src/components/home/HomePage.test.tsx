import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { generated } from '@semochal/api-client';
import { HomePage } from './HomePage';
import { HOME_CHALLENGE_LISTS } from './home-queries';
import { CHALLENGE_THEMES } from '@/components/categories/challenge-themes';

vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/ui/ScrollRail', () => ({
  ScrollRail: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/contests/SmallCardRail', () => ({
  SmallCardRail: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/contests/ResponsiveContestCard', () => ({
  ResponsiveContestCard: ({ contest }: { contest: { id: string; title: string } }) => (
    <article data-testid="contest-card">{contest.title}</article>
  ),
}));
vi.mock('@/components/teams/TeamCard', () => ({
  TeamCard: ({ team }: { team: { id: string; name: string } }) => (
    <article data-testid="team-card">{team.name}</article>
  ),
}));
vi.mock('@/components/ads/AdCarousel', () => ({ AdCarousel: () => null }));
vi.mock('@/components/ads/SponsoredContestCard', () => ({
  SponsoredContestCard: ({ contest }: { contest: { title: string } }) => (
    <article data-testid="contest-card">광고 {contest.title}</article>
  ),
}));
const mocks = vi.hoisted(() => ({
  authUser: undefined as { name?: string } | undefined,
}));
// 기본은 비로그인 — 추천 섹션은 대체(인기순) 목록 로딩을 따라간다.
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ user: mocks.authUser }),
}));
vi.mock('@semochal/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@semochal/api-client')>();
  return {
    ...actual,
    generated: {
      useListPublicAds: vi.fn(),
      useListRecommendedAds: vi.fn(),
      useListTeams: vi.fn(),
      useListRecommendedChallenges: vi.fn(),
      useListChallenges: vi.fn(),
    },
  };
});

type ChallengeListKey = keyof typeof HOME_CHALLENGE_LISTS;
type ChallengeListState = { items: unknown[]; pending?: boolean };

const challengeItem = (id: string) => ({
  id,
  title: `공모전 ${id}`,
  category: '기획',
  endDate: new Date(Date.now() + 5 * 86_400_000).toISOString(),
});

// 쿼리 키처럼 파라미터 값으로 섹션을 구분한다(인기 이벤트 탭은 매 렌더 새 객체를 넘긴다).
function mockChallenges(states: Partial<Record<ChallengeListKey, ChallengeListState>> = {}) {
  vi.mocked(generated.useListChallenges).mockImplementation(((params: unknown) => {
    const key = (Object.keys(HOME_CHALLENGE_LISTS) as ChallengeListKey[]).find(
      (candidate) => JSON.stringify(HOME_CHALLENGE_LISTS[candidate]) === JSON.stringify(params),
    );
    const state = key ? states[key] : undefined;
    if (!state || state.pending) {
      return { data: undefined, isPending: true, isError: false } as never;
    }
    return {
      data: {
        status: 200,
        data: { items: state.items, nextCursor: null, total: state.items.length },
      },
      isPending: false,
      isError: false,
    } as never;
  }) as never);
}

function mockTeams(state: { items: unknown[]; pending?: boolean }) {
  vi.mocked(generated.useListTeams).mockReturnValue(
    state.pending
      ? ({ data: undefined, isPending: true, isError: false } as never)
      : ({
          data: { status: 200, data: state.items },
          isPending: false,
          isError: false,
        } as never),
  );
}

function mockCommon() {
  vi.mocked(generated.useListRecommendedAds).mockReturnValue({ data: undefined } as never);
  vi.mocked(generated.useListPublicAds).mockReturnValue({ data: undefined } as never);
  vi.mocked(generated.useListRecommendedChallenges).mockReturnValue({
    data: undefined,
    isPending: true,
    isError: false,
  } as never);
}

describe('HomePage loading skeletons', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authUser = undefined;
    mockCommon();
  });

  afterEach(() => {
    cleanup();
  });

  it('모든 목록이 로딩 중이면 섹션별 스켈레톤을 보여준다', () => {
    mockTeams({ items: [], pending: true });
    mockChallenges();

    render(<HomePage />);

    const expected: [string, number][] = [
      ['추천 공모전을 불러오는 중입니다', 8],
      ['모집 중인 팀을 불러오는 중입니다', 8],
      ['마감임박 공모전을 불러오는 중입니다', 12],
      ['인기 공모전을 불러오는 중입니다', 10],
      ['인기 이벤트를 불러오는 중입니다', 10],
      ['부트캠프 공모전을 불러오는 중입니다', 5],
      ['최신 공모전을 불러오는 중입니다', 5],
    ];
    for (const [name, count] of expected) {
      const status = screen.getByRole('status', { name });
      expect(status.querySelectorAll('[data-skeleton-card]')).toHaveLength(count);
    }
    expect(screen.queryByTestId('contest-card')).toBeNull();
    expect(screen.queryByTestId('team-card')).toBeNull();
  });

  it('데이터가 도착하면 스켈레톤 대신 실제 카드를 보여준다', () => {
    mockTeams({ items: [{ id: 't1', title: '팀 하나', openRoles: [], filledRoles: [] }] });
    mockChallenges({
      recommendationFallback: { items: [challengeItem('c1'), challengeItem('c2')] },
      deadline: { items: [challengeItem('c3')] },
      popular: { items: [challengeItem('c4'), challengeItem('c5')] },
      popularEventsFirstTheme: { items: [challengeItem('c8')] },
      bootcamp: { items: [challengeItem('c6')] },
      latest: { items: [challengeItem('c7')] },
    });

    render(<HomePage />);

    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getAllByTestId('contest-card').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('team-card').length).toBeGreaterThan(0);
    // 인기 섹션은 대표 카드 없이 같은 카드 2장(c4, c5)을 나열한다(데스크톱·모바일 레일 모두 렌더링).
    expect(screen.getByText('가장 인기많은 공모전')).toBeTruthy();
    expect(screen.getAllByText('공모전 c4').length).toBeGreaterThan(0);
    expect(screen.getAllByText('공모전 c5').length).toBeGreaterThan(0);
  });

  it('결과가 0건이면 섹션과 스켈레톤을 모두 숨긴다', () => {
    mockTeams({ items: [] });
    mockChallenges({
      recommendationFallback: { items: [] },
      deadline: { items: [] },
      popular: { items: [] },
      popularEventsFirstTheme: { items: [] },
      bootcamp: { items: [] },
      latest: { items: [] },
    });

    render(<HomePage />);

    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByTestId('contest-card')).toBeNull();
    expect(screen.queryByText('팀원모집중')).toBeNull();
    expect(screen.queryByText('가장 인기많은 공모전')).toBeNull();
    expect(screen.queryByText('취준생에게 딱 맞는 부트 캠프!')).toBeNull();
  });

  it('로그인 사용자는 추천 도착 전까지 스켈레톤을 보여주고 도착 후 카드로 바꾼다', () => {
    mocks.authUser = { name: '지영' };
    mockTeams({ items: [] });
    // 대체(인기순) 목록은 이미 도착했지만 로그인 사용자는 추천 응답을 기다린다.
    mockChallenges({
      recommendationFallback: { items: [challengeItem('c0')] },
      deadline: { items: [] },
      popular: { items: [] },
      bootcamp: { items: [] },
      latest: { items: [] },
    });

    const { rerender } = render(<HomePage />);

    expect(screen.getByRole('status', { name: '추천 공모전을 불러오는 중입니다' })).toBeTruthy();
    expect(screen.queryByTestId('contest-card')).toBeNull();

    vi.mocked(generated.useListRecommendedChallenges).mockReturnValue({
      data: { status: 200, data: { items: [challengeItem('r1'), challengeItem('r2')] } },
      isPending: false,
      isError: false,
    } as never);
    rerender(<HomePage />);

    expect(screen.queryByRole('status', { name: '추천 공모전을 불러오는 중입니다' })).toBeNull();
    expect(screen.getAllByTestId('contest-card').length).toBeGreaterThan(0);
  });

  it('로그인 사용자의 추천 조회가 실패하면 스켈레톤을 거두고 섹션을 숨긴다', () => {
    mocks.authUser = { name: '지영' };
    mockTeams({ items: [] });
    // 추천 에러 시에도 waitingForRecommendations는 true로 남는다 — 에러 가드가 없으면 스켈레톤이 무한 잔류한다.
    vi.mocked(generated.useListRecommendedChallenges).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
    } as never);
    mockChallenges({
      recommendationFallback: { items: [challengeItem('c1')] },
      deadline: { items: [] },
      popular: { items: [] },
      bootcamp: { items: [] },
      latest: { items: [] },
    });

    render(<HomePage />);

    expect(screen.queryByRole('status', { name: '추천 공모전을 불러오는 중입니다' })).toBeNull();
    expect(screen.queryByText(/님에게 맞는 AI 추천/)).toBeNull();
  });

  it('스켈레톤 shimmer 애니메이션은 prefers-reduced-motion에서 비활성화된다', () => {
    mockTeams({ items: [], pending: true });
    mockChallenges();

    render(<HomePage />);

    const styleText = Array.from(document.querySelectorAll('style'))
      .map((style) => style.textContent ?? '')
      .join('\n');
    expect(styleText).toContain('prefers-reduced-motion');
  });
});

describe('HomePage 섹션 배치와 인기 페이지네이션', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authUser = undefined;
    mockCommon();
  });

  afterEach(() => {
    cleanup();
  });

  it('홈 섹션을 AI추천 → 마감임박 D-7 → 팀원모집 → 가장 인기 → 부트캠프 순서로 보여준다', () => {
    mockTeams({ items: [{ id: 't1', title: '팀 하나', openRoles: [], filledRoles: [] }] });
    mockChallenges({
      recommendationFallback: { items: [challengeItem('r1')] },
      deadline: { items: [challengeItem('d1')] },
      popular: { items: [challengeItem('p1')] },
      popularEventsFirstTheme: { items: [challengeItem('e1')] },
      bootcamp: { items: [challengeItem('b1')] },
      latest: { items: [] },
    });

    render(<HomePage />);

    const headings = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      '회원님에게 맞는 AI 추천',
      '마감임박 D-7마감임박! 지금 해야하는 챌린지',
      '팀원모집중',
      '가장 인기많은 공모전',
      '지금 가장 인기있는 이벤트',
      '취준생에게 딱 맞는 부트 캠프!',
    ]);
    expect(HOME_CHALLENGE_LISTS.popular.limit).toBe(12);
  });

  it('광고로 고른 공모전을 AI 추천 맨 앞에 한 번만 보여주고 전체 카드 수는 유지한다', () => {
    mockTeams({ items: [] });
    vi.mocked(generated.useListRecommendedAds).mockReturnValue({
      data: { status: 200, data: [{ adId: 'ad-1', challenge: challengeItem('r3') }] },
    } as never);
    mockChallenges({
      recommendationFallback: {
        items: Array.from({ length: 8 }, (_, index) => challengeItem(`r${index + 1}`)),
      },
      deadline: { items: [] },
      popular: { items: [] },
      popularEventsFirstTheme: { items: [] },
      bootcamp: { items: [] },
      latest: { items: [] },
    });

    render(<HomePage />);

    expect(screen.getAllByTestId('contest-card').map((card) => card.textContent)).toEqual([
      '광고 공모전 r3',
      ...['r1', 'r2', 'r4', 'r5', 'r6', 'r7', 'r8'].map((id) => `공모전 ${id}`),
    ]);
  });

  it('데스크톱에서도 팀원모집 제목과 /teams 더보기 링크를 보여준다', () => {
    mockTeams({ items: [{ id: 't1', title: '팀 하나', openRoles: [], filledRoles: [] }] });
    mockChallenges({
      recommendationFallback: { items: [] },
      deadline: { items: [] },
      popular: { items: [] },
      bootcamp: { items: [] },
      latest: { items: [] },
    });

    render(<HomePage />);

    const teamHeading = screen.getByRole('heading', { name: '팀원모집중' });
    const headerRow = teamHeading.parentElement!;
    expect(
      within(headerRow)
        .getByRole('link', { name: /더보기/ })
        .getAttribute('href'),
    ).toBe('/teams');
  });

  it('가장 인기 공모전 12개를 데스크톱에서 5개씩 페이지로 나눠 보여준다', async () => {
    const user = userEvent.setup();
    mockTeams({ items: [] });
    const popularItems = Array.from({ length: 12 }, (_, index) => challengeItem(`p${index + 1}`));
    mockChallenges({
      recommendationFallback: { items: [] },
      deadline: { items: [] },
      popular: { items: popularItems },
      bootcamp: { items: [] },
      latest: { items: [] },
    });

    render(<HomePage />);

    const popularSection = screen
      .getByRole('heading', { name: '가장 인기많은 공모전' })
      .closest('section')!;
    // SectionHeader, spacer div 다음의 DesktopOnly > PopularGrid
    const desktopGrid = popularSection.children[2].firstElementChild as HTMLElement;
    expect(within(desktopGrid as HTMLElement).getAllByTestId('contest-card')).toHaveLength(5);
    expect(within(desktopGrid as HTMLElement).getByText('공모전 p1')).toBeTruthy();
    expect(within(desktopGrid as HTMLElement).queryByText('공모전 p6')).toBeNull();

    const prev = within(popularSection).getByRole('button', { name: '이전 인기 공모전' });
    const next = within(popularSection).getByRole('button', { name: '다음 인기 공모전' });
    // 페이지 버튼은 데스크톱 전용(DesktopOnly > PopularPager)으로만 노출한다.
    expect(prev.parentElement?.parentElement?.parentElement).toBe(popularSection.children[0]);
    expect(prev.hasAttribute('disabled')).toBe(true);

    await user.click(next);
    expect(within(desktopGrid as HTMLElement).getByText('공모전 p6')).toBeTruthy();
    expect(within(desktopGrid as HTMLElement).queryByText('공모전 p1')).toBeNull();

    await user.click(next);
    expect(within(desktopGrid as HTMLElement).getAllByTestId('contest-card')).toHaveLength(2);
    expect(within(desktopGrid as HTMLElement).getByText('공모전 p11')).toBeTruthy();
    expect(next.hasAttribute('disabled')).toBe(true);

    await user.click(prev);
    expect(within(desktopGrid as HTMLElement).getByText('공모전 p6')).toBeTruthy();
    expect(prev.hasAttribute('disabled')).toBe(false);
  });
});

describe('HomePage 지금 가장 인기있는 이벤트', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authUser = undefined;
    mockCommon();
  });

  afterEach(() => {
    cleanup();
  });

  it('홈 카테고리 12개 탭과 고른 카테고리의 인기 공모전 5개를 보여준다', async () => {
    const user = userEvent.setup();
    mockTeams({ items: [] });
    mockChallenges({
      popularEventsFirstTheme: {
        items: Array.from({ length: 5 }, (_, index) => challengeItem(`e${index + 1}`)),
      },
    });

    render(<HomePage />);

    const section = screen
      .getByRole('heading', { name: '지금 가장 인기있는 이벤트' })
      .closest('section')!;
    const style = getComputedStyle(within(section).getByRole('tablist'));
    expect(style.flexWrap).toBe('nowrap');
    expect(style.overflowX).toBe('auto');
    const tabs = within(section).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(
      CHALLENGE_THEMES.map((theme) => theme.label),
    );
    expect(tabs).toHaveLength(12);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    expect(
      within(within(section).getByRole('tabpanel')).getAllByTestId('contest-card'),
    ).toHaveLength(10); // 데스크톱 그리드 + 모바일 레일
    expect(
      within(section)
        .getByRole('link', { name: /더보기/ })
        .getAttribute('href'),
    ).toBe(`/categories/${CHALLENGE_THEMES[0]!.slug}`);

    await user.click(tabs[3]!);
    const second = CHALLENGE_THEMES[3]!.slug;
    expect(generated.useListChallenges).toHaveBeenLastCalledWith(
      { theme: second, sort: 'popular', includeClosed: false, limit: 5 },
      expect.anything(),
    );
    expect(within(section).getAllByRole('tab')[3]!.getAttribute('aria-selected')).toBe('true');
    expect(
      within(section)
        .getByRole('link', { name: /더보기/ })
        .getAttribute('href'),
    ).toBe(`/categories/${second}`);
  });
});
