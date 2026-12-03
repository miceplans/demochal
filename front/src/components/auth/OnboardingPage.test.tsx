import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, describe, expect, it, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@emotion/react';
import { theme } from '@/styles/theme';
import { OnboardingPage } from './AuthPages';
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

  it('toggles an interest chip and enables the next button only when selected', async () => {
    const user = userEvent.setup();
    await renderOnboarding('interests');

    const chip = screen.getByRole('button', { name: 'IT/SW' });
    const next = screen.getByRole('button', { name: '다음' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect((next as HTMLButtonElement).disabled).toBe(true);

    await user.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect((next as HTMLButtonElement).disabled).toBe(false);

    await user.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect((next as HTMLButtonElement).disabled).toBe(true);
  });

  it('toggles a purpose check option and enables the next button only when selected', async () => {
    const user = userEvent.setup();
    await renderOnboarding('purpose');

    const option = screen.getByRole('button', { name: '상금이 목적이예요' });
    const next = screen.getByRole('button', { name: '다음' });
    expect(option.getAttribute('aria-pressed')).toBe('false');
    expect((next as HTMLButtonElement).disabled).toBe(true);

    await user.click(option);
    expect(option.getAttribute('aria-pressed')).toBe('true');
    expect((next as HTMLButtonElement).disabled).toBe(false);
  });

  it('selects an activity from the dropdown and moves to the next step', async () => {
    const user = userEvent.setup();
    await renderOnboarding('activity');

    const next = screen.getByRole('button', { name: '다음' });
    expect((next as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole('combobox', { name: '현재 활동' }));
    await user.click(screen.getByRole('option', { name: '대학생' }));

    expect((next as HTMLButtonElement).disabled).toBe(false);
    await user.click(next);
    expect(mocks.push).toHaveBeenCalledWith('/onboarding/interests');
  });

  it('saves the collected survey selections on the final step', async () => {
    useUserStore.setState({
      survey: {
        interests: ['IT/SW'],
        purpose: ['상금이 목적이예요'],
        challenge: ['공모전'],
      },
    });
    const user = userEvent.setup();
    await renderOnboarding('challenge');

    const finish = screen.getByRole('button', { name: '완료' });
    expect((finish as HTMLButtonElement).disabled).toBe(false);

    await user.click(finish);

    expect(mocks.mutate).toHaveBeenCalledWith({
      data: {
        interests: ['IT/SW'],
        purposes: ['상금이 목적이예요'],
        challengeTypes: ['공모전'],
      },
    });
    expect(mocks.celebrate).toHaveBeenCalled();
    expect(mocks.replace).toHaveBeenCalledWith('/');
  });

  it.each([
    ['activity', 0, 25, '1'],
    ['interests', 25, 50, '2'],
    ['purpose', 50, 75, '3'],
    ['challenge', 75, 100, '4'],
  ])(
    'renders the %s step progress bar filled to %s%% with a fill animation from %s%%',
    async (step, fromWidth, toWidth, valueNow) => {
      await renderOnboarding(step);

      const progress = screen.getByRole('progressbar');
      expect(progress.getAttribute('aria-valuenow')).toBe(valueNow);
      const fill = progress.firstElementChild as HTMLElement;
      expect(fill.className).not.toBe('');

      const styleText = Array.from(document.querySelectorAll('style'))
        .map((s) => s.textContent ?? '')
        .join('\n');
      // 마운트 시 이전 스텝 폭(from)에서 현재 스텝 폭(to)으로 채우는 keyframes와
      // 애니메이션 비활성화 선언이 주입된다. 이름에 from-to가 붙어 변형이 구분된다.
      expect(styleText).toContain(`semo-onboarding-bar-fill-${fromWidth}-${toWidth}`);
      expect(styleText).toContain(`width:${fromWidth}%`);
      expect(styleText).toContain(`width:${toWidth}%`);
      expect(styleText).toContain('prefers-reduced-motion');
    },
  );

  it('keeps per-variant keyframes independent when steps are revisited in one session', async () => {
    const first = await renderOnboarding('interests');
    first.unmount();
    await renderOnboarding('activity');

    const styleText = Array.from(document.querySelectorAll('style'))
      .map((s) => s.textContent ?? '')
      .join('\n');
    // browser back 등으로 변형을 재방문할 때도 이름 충돌 없이 각 keyframes가 유지돼야 한다.
    expect(styleText).toContain('semo-onboarding-bar-fill-25-50');
    expect(styleText).toContain('semo-onboarding-bar-fill-0-25');
  });

  it('applies a horizontal slide-in animation to the step content like the home carousel', async () => {
    await renderOnboarding('interests');

    const styleText = Array.from(document.querySelectorAll('style'))
      .map((s) => s.textContent ?? '')
      .join('\n');
    expect(styleText).toContain('semo-onboarding-step-in');
    expect(styleText).toContain('translateX');
    expect(styleText).toContain('.5s ease-in-out');
    expect(styleText).toContain('prefers-reduced-motion');
  });
});
