import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { generated } from '@semochal/api-client';
import { HomePage } from './HomePage';
import { HOME_CHALLENGE_LISTS } from './home-queries';

vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/ui/ScrollRail', () => ({
  ScrollRail: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/contests/FeaturedContestShowcase', () => ({
  FeaturedContestShowcase: ({ contests }: { contests: { id: string }[] }) => (
    <div data-testid="featured-showcase">{contests.length}</div>
  ),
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

// HomePage는 HOME_CHALLENGE_LISTS의 객체를 그대로 넘기므로 참조 비교로 섹션을 구분한다.
function mockChallenges(states: Partial<Record<ChallengeListKey, ChallengeListState>> = {}) {
  vi.mocked(generated.useListChallenges).mockImplementation(((params: unknown) => {
    const key = (Object.keys(HOME_CHALLENGE_LISTS) as ChallengeListKey[]).find(
      (candidate) => HOME_CHALLENGE_LISTS[candidate] === params,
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
      ['인기 공모전을 불러오는 중입니다', 5],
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
      bootcamp: { items: [challengeItem('c6')] },
      latest: { items: [challengeItem('c7')] },
    });

    render(<HomePage />);

    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getAllByTestId('contest-card').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('team-card').length).toBeGreaterThan(0);
    expect(screen.getByTestId('featured-showcase')).toBeTruthy();
  });

  it('결과가 0건이면 섹션과 스켈레톤을 모두 숨긴다', () => {
    mockTeams({ items: [] });
    mockChallenges({
      recommendationFallback: { items: [] },
      deadline: { items: [] },
      popular: { items: [] },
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
