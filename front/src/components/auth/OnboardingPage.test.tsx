import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, describe, expect, it, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@emotion/react';
import { theme } from '@/styles/theme';
import { OnboardingPage } from './OnboardingPage';
import { useUserStore } from '@/stores/useUserStore';

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    constructor(readonly status: number) {
      super('API error');
    }
  }
  const m = {
    push: vi.fn(),
    replace: vi.fn(),
    invalidateQueries: vi.fn(),
    refetch: vi.fn(),
    celebrate: vi.fn(),
    onSuccess: undefined as (() => void) | undefined,
    authResult: {
      isFetchedAfterMount: true,
      isFetching: false,
      isError: false,
      data: {
        status: 200,
        data: {
          onboardingSurvey: null,
          termsAgreements: { terms: 'now', privacy: 'now', age14: 'now' },
        },
      },
    },
    MockApiError,
    mutate: vi.fn(() => m.onSuccess?.()),
  };
  return m;
});

vi.mock('@/features/auth/AuthProvider', () => import('@/test/auth-mock'));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  usePathname: () => '/onboarding/activity',
}));
vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Logo: () => <div />,
}));
vi.mock('@/lib/confetti', () => ({ celebrateBadgeAcquisition: mocks.celebrate }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));
vi.mock('@semochal/api-client', () => ({
  ApiError: mocks.MockApiError,
  generated: {
    useGetMyAuthInfo: () => ({ ...mocks.authResult, refetch: mocks.refetch }),
    useSaveOnboardingSurvey: (options: { mutation?: { onSuccess?: () => void } }) => {
      mocks.onSuccess = options.mutation?.onSuccess;
      return { isPending: false, mutate: mocks.mutate };
    },
    getGetMyAuthInfoQueryKey: () => ['auth', 'me'],
  },
}));

// 설문 화면은 진입 시 /auth/me를 다시 조회(refetch)한 뒤에만 그려지므로, 그 조회가 끝날 때까지 기다린다.
async function renderOnboarding(step: string) {
  const rendered = render(
    <ThemeProvider theme={theme}>
      <OnboardingPage step={step} />
    </ThemeProvider>,
  );
  await act(async () => {});
  return rendered;
}

describe('OnboardingPage', () => {
  afterEach(cleanup);
  beforeEach(() => {
    vi.clearAllMocks();
    useUserStore.setState({ survey: {} });
  });

  it('sends a member without the required agreements to the agreements step first', async () => {
    const original = mocks.authResult;
    mocks.authResult = {
      ...original,
      data: { status: 200, data: { onboardingSurvey: null, termsAgreements: null } },
    } as unknown as typeof original;
    try {
      await renderOnboarding('activity');
      expect(mocks.replace).toHaveBeenCalledWith('/onboarding/agreements');
      expect(screen.queryByRole('button', { name: '다음' })).toBeNull();
    } finally {
      mocks.authResult = original;
    }
  });

  it('walks through the intro slides and the survey notice before the activity wheel', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await renderOnboarding('activity');

      expect(screen.getByRole('heading', { name: /특별한 챌린지를/ })).toBeTruthy();
      await user.click(screen.getByRole('button', { name: '다음' }));
      expect(screen.getByRole('heading', { name: /나에게 딱 맞는 팀을/ })).toBeTruthy();
      await user.click(screen.getByRole('button', { name: '다음' }));
      expect(screen.getByRole('heading', { name: /가장 유력한 챌린지에/ })).toBeTruthy();
      await user.click(screen.getByRole('button', { name: '다음' }));

      expect(screen.getByRole('status').textContent).toContain('간단한 설문으로');
      expect(screen.queryByRole('button', { name: '다음' })).toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(2000);
      });

      expect(screen.getByRole('listbox', { name: '현재 활동' })).toBeTruthy();
      // 휠은 항상 한 항목이 가운데 놓이므로 첫 항목이 기본 선택된다.
      expect(useUserStore.getState().survey.activity).toEqual(['초등학생']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('swipes between intro cards and highlights the matching dot', async () => {
    await renderOnboarding('activity');
    const dots = () => screen.getAllByRole('button', { name: /번째 소개$/ });
    const current = () => dots().map((d) => d.getAttribute('aria-current'));
    const viewport = screen.getByRole('region', { name: '세모챌 소개' }).firstElementChild!;
    const swipe = (from: number, to: number) => {
      fireEvent.pointerDown(viewport, { pointerId: 1, clientX: from, button: 0 });
      fireEvent.pointerMove(viewport, { pointerId: 1, clientX: to });
      fireEvent.pointerUp(viewport, { pointerId: 1, clientX: to });
    };
    expect(current()).toEqual(['true', 'false', 'false']);

    swipe(300, 200); // 왼쪽으로 밀면 다음 카드
    expect(screen.getByRole('heading', { name: /나에게 딱 맞는 팀을/ })).toBeTruthy();
    expect(current()).toEqual(['false', 'true', 'false']);

    swipe(200, 180); // 기준 거리보다 짧으면 그대로
    expect(current()).toEqual(['false', 'true', 'false']);

    swipe(100, 250); // 오른쪽으로 밀면 이전 카드
    expect(current()).toEqual(['true', 'false', 'false']);

    swipe(100, 250); // 첫 카드에서 더 앞으로는 가지 않는다
    expect(current()).toEqual(['true', 'false', 'false']);

    fireEvent.click(dots()[2]!);
    expect(screen.getByRole('heading', { name: /가장 유력한 챌린지에/ })).toBeTruthy();
    expect(current()).toEqual(['false', 'false', 'true']);
    swipe(300, 100); // 마지막 카드에서 밀어도 설문 안내로 넘어가지 않는다(다음 버튼으로만)
    expect(current()).toEqual(['false', 'false', 'true']);
  });

  it('selects an activity from the wheel and moves to the next step', async () => {
    useUserStore.setState({ survey: { activity: ['초등학생'] } });
    const user = userEvent.setup();
    await renderOnboarding('activity');

    // 이미 활동을 고른 적이 있으면 소개 슬라이드 없이 휠부터 보여준다.
    const option = screen.getByRole('option', { name: '대학생' });
    expect(option.getAttribute('aria-selected')).toBe('false');
    await user.click(option);
    expect(option.getAttribute('aria-selected')).toBe('true');
    expect(useUserStore.getState().survey.activity).toEqual(['대학생']);

    await user.click(screen.getByRole('button', { name: '다음' }));
    expect(mocks.push).toHaveBeenCalledWith('/onboarding/interests');
  });

  it('moves the wheel selection with the arrow keys', async () => {
    useUserStore.setState({ survey: { activity: ['중학생'] } });
    const user = userEvent.setup();
    await renderOnboarding('activity');

    screen.getByRole('listbox', { name: '현재 활동' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(useUserStore.getState().survey.activity).toEqual(['고등학생']);
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(useUserStore.getState().survey.activity).toEqual(['초등학생']);
  });

  it('fades the screen edges until every section is answered and moves on after an answer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { container } = await renderOnboarding('interests');
      const fades = () =>
        [...container.querySelectorAll('[data-hidden]')].map((el) =>
          el.getAttribute('data-hidden'),
        );
      const section = (t: string) =>
        screen.getByRole('heading', { name: new RegExp(t) }).closest('section');
      expect(fades()).toEqual(['false', 'false']);

      await user.click(screen.getByRole('button', { name: 'IT' }));
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(scrolled.at(-1)).toBe(section('참여 목적은'));

      await user.click(screen.getByRole('button', { name: '상금이 목적이에요' }));
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(scrolled.at(-1)).toBe(section('어떤 도전에'));

      await user.click(screen.getByRole('button', { name: '공모전' }));
      // 모두 답하면 가장자리 흐림을 걷어내 전부 보인다.
      expect(fades()).toEqual(['true', 'true']);
    } finally {
      Element.prototype.scrollIntoView = original;
      vi.useRealTimers();
    }
  });

  it('enables the next button only when every section has a selection', async () => {
    const user = userEvent.setup();
    await renderOnboarding('interests');

    const next = screen.getByRole('button', { name: '다음' });
    const chip = screen.getByRole('button', { name: 'IT' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect((next as HTMLButtonElement).disabled).toBe(true);

    await user.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: '상금이 목적이에요' }));
    expect((next as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: '공모전' }));
    expect((next as HTMLButtonElement).disabled).toBe(false);

    await user.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect((next as HTMLButtonElement).disabled).toBe(true);
  });

  it('saves the collected survey selections, dropping stale options from older versions', async () => {
    useUserStore.setState({
      survey: {
        activity: ['대학생'],
        interests: ['IT/SW', '음악'],
        purpose: ['포트폴리오를 쌓고 싶어요'],
        challenge: ['공모전', '해커톤'],
      },
    });
    const user = userEvent.setup();
    await renderOnboarding('interests');

    await user.click(screen.getByRole('button', { name: '다음' }));

    expect(mocks.mutate).toHaveBeenCalledWith({
      data: {
        interests: ['음악'],
        purposes: ['포트폴리오를 쌓고 싶어요'],
        challengeTypes: ['공모전'],
        activity: '대학생',
        occupation: '대학생',
      },
    });
    expect(mocks.celebrate).toHaveBeenCalled();
    expect(mocks.replace).toHaveBeenCalledWith('/');
  });

  it('saves school grades as their own occupation and 취준생 as 취업준비생', async () => {
    const user = userEvent.setup();
    for (const [activity, occupation] of [
      ['초등학생', '초등학생'],
      ['고등학생', '고등학생'],
      ['취준생', '취업준비생'],
    ] as const) {
      useUserStore.setState({
        survey: {
          activity: [activity],
          interests: ['IT'],
          purpose: ['상금이 목적이에요'],
          challenge: ['공모전'],
        },
      });
      const view = await renderOnboarding('interests');
      await user.click(screen.getByRole('button', { name: '다음' }));
      expect(mocks.mutate).toHaveBeenLastCalledWith({
        data: expect.objectContaining({ activity, occupation }),
      });
      view.unmount();
    }
  });
});
