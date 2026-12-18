import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@emotion/react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { InterestsPage } from './InterestsPage';

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  meLoaded: true,
  managedTeams: [] as Array<Record<string, unknown>>,
  myApplications: [] as Array<Record<string, unknown>>,
  myTeamApplications: [] as Array<Record<string, unknown>>,
  myNotifications: [] as Array<Record<string, unknown>>,
  interests: [] as string[],
  purposes: ['상금이 목적이에요'] as string[],
  challengeTypes: ['공모전'] as string[],
  saveInterestsMutate: vi.fn(),
  push: vi.fn(),
  me: { name: '홍길동', bio: '안녕하세요' } as {
    name: string;
    bio: string;
    externalLinks?: { label: string; url: string }[];
  },
}));

vi.mock('@/features/auth/AuthProvider', () => import('@/test/auth-mock'));
vi.mock('@semochal/api-client', () => ({
  ApiError: class ApiError extends Error {},
  generated: {
    useGetMyAuthInfo: () => ({
      data: mocks.meLoaded ? { status: 200, data: mocks.me } : undefined,
    }),
    useGetInterests: () => ({
      data: {
        status: 200,
        data: {
          categories: mocks.interests,
          purposes: mocks.purposes,
          challengeTypes: mocks.challengeTypes,
          activity: '고등학생',
          occupation: '청소년',
        },
      },
      isSuccess: true,
      isError: false,
    }),
    useSaveInterests: () => ({ mutate: mocks.saveInterestsMutate, isPending: false }),
    getGetInterestsQueryKey: () => ['interests'],
    getListRecommendedChallengesQueryKey: () => ['recommendedChallenges'],
    getListChallengesQueryKey: () => ['challenges'],
    useUpdateMyProfile: () => ({ mutateAsync: mocks.mutateAsync }),
    useRequestPresignedUpload: () => ({ mutateAsync: vi.fn() }),
    useFinalizeUpload: () => ({ mutateAsync: vi.fn() }),
    useCreateCertificate: () => ({ mutateAsync: vi.fn() }),
    getListMyCertificatesQueryKey: () => ['certificates'],
    useListMyCertificates: () => ({ data: { data: [] } }),
    useListMyTeamApplications: () => ({
      data: { status: 200, data: mocks.myTeamApplications },
      isPending: false,
      isError: false,
    }),
    useListMyApplications: () => ({
      data: { status: 200, data: mocks.myApplications },
      isPending: false,
      isError: false,
    }),
    useListManagedTeams: () => ({
      data: { status: 200, data: mocks.managedTeams },
      isPending: false,
      isError: false,
    }),
    useListMyNotifications: () => ({
      data: { status: 200, data: mocks.myNotifications },
      isPending: false,
      isError: false,
    }),
    getListMyNotificationsQueryKey: () => ['notifications'],
    useMarkNotificationRead: () => ({ mutate: vi.fn(), isPending: false }),
    useUpdateTeamMember: () => ({ mutate: vi.fn(), isPending: false }),
    getGetMyAuthInfoQueryKey: () => ['myAuthInfo'],
  },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));

vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Content: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  MyShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  myMenu: [],
}));

vi.mock('@/components/common/Toast', () => ({
  useToast: () => ({ success: mocks.success, error: mocks.error }),
}));

// 실제 Modal은 닫힌 dialog도 children을 렌더하므로, 열림 상태 기준으로만 렌더한다.
vi.mock('@/components/common/Feedback', () => ({
  Modal: ({
    open,
    title,
    children,
  }: {
    open: boolean;
    title: string;
    children: React.ReactNode;
  }) => (open ? <section aria-label={title}>{children}</section> : null),
}));

describe('InterestsPage 온볼딩 관심분야', () => {
  afterEach(() => {
    cleanup();
    mocks.interests = [];
    vi.clearAllMocks();
  });

  function renderInterestsPage() {
    const queryClient = new QueryClient();
    return render(
      <ThemeProvider theme={theme}>
        <QueryClientProvider client={queryClient}>
          <InterestsPage />
        </QueryClientProvider>
      </ThemeProvider>,
    );
  }

  const SURVEY_REST = { purposes: ['상금이 목적이에요'], challengeTypes: ['공모전'] };

  it('온보딩과 같은 세 섹션에 서버의 설문 결과가 선택된 상태로 표시된다', () => {
    mocks.interests = ['IT', '음악'];
    renderInterestsPage();

    expect(screen.getByRole('heading', { name: /어떤 분야에/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /참여 목적은 무엇인가요/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /어떤 도전에/ })).toBeTruthy();
    expect(screen.getByText('고등학생')).toBeTruthy();
    expect(screen.getByText('청소년')).toBeTruthy();
    const pressed = (name: string) =>
      screen.getByRole('button', { name }).getAttribute('aria-pressed');
    expect(pressed('IT')).toBe('true');
    expect(pressed('음악')).toBe('true');
    expect(pressed('디자인')).toBe('false');
    expect(pressed('상금이 목적이에요')).toBe('true');
    expect(pressed('공모전')).toBe('true');
    expect(pressed('채용')).toBe('false');
  });

  it('예전 설문 어휘도 선택된 칩으로 표시되고, 해제한 뒤 저장하면 빠지고 칩은 남는다', async () => {
    mocks.interests = ['IT/SW', '취업'];
    mocks.saveInterestsMutate.mockImplementation(
      (_data: unknown, options: { onSuccess?: () => void }) => options?.onSuccess?.(),
    );
    const user = userEvent.setup();

    renderInterestsPage();
    const legacy = screen.getByRole('button', { name: 'IT/SW' });
    expect(legacy.getAttribute('aria-pressed')).toBe('true');
    await user.click(legacy);
    await user.click(screen.getByRole('button', { name: '저장하기' }));

    expect(mocks.saveInterestsMutate).toHaveBeenCalledWith(
      { data: { categories: ['취업'], ...SURVEY_REST } },
      expect.anything(),
    );
    expect(screen.getByRole('button', { name: 'IT/SW' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(mocks.success).toHaveBeenCalledWith('관심분야를 저장했어요');
  });

  it('참여 목적·도전 종류를 바꿔 저장하면 세 섹션 값이 함께 실린다', async () => {
    mocks.interests = ['IT'];
    const user = userEvent.setup();

    renderInterestsPage();
    await user.click(screen.getByRole('button', { name: '디자인' }));
    await user.click(screen.getByRole('button', { name: '포트폴리오를 쌓고 싶어요' }));
    await user.click(screen.getByRole('button', { name: '공모전' }));
    await user.click(screen.getByRole('button', { name: '채용' }));
    await user.click(screen.getByRole('button', { name: '저장하기' }));

    expect(mocks.saveInterestsMutate).toHaveBeenCalledWith(
      {
        data: {
          categories: ['IT', '디자인'],
          purposes: ['상금이 목적이에요', '포트폴리오를 쌓고 싶어요'],
          challengeTypes: ['채용'],
        },
      },
      expect.anything(),
    );
  });

  it('저장 후 재조회돼 서버 목록에서 빠져도 해제한 예전 어휘 칩은 남아 재선택 가능하다', async () => {
    mocks.interests = ['IT/SW', '취업'];
    mocks.saveInterestsMutate.mockImplementation(
      (_data: unknown, options: { onSuccess?: () => void }) => options?.onSuccess?.(),
    );
    const user = userEvent.setup();
    const view = (
      <ThemeProvider theme={theme}>
        <QueryClientProvider client={new QueryClient()}>
          <InterestsPage />
        </QueryClientProvider>
      </ThemeProvider>
    );
    const { rerender } = render(view);

    await user.click(screen.getByRole('button', { name: 'IT/SW' }));
    await user.click(screen.getByRole('button', { name: '저장하기' }));

    mocks.interests = ['취업'];
    rerender(view);

    const chip = screen.getByRole('button', { name: 'IT/SW' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    await user.click(chip);
    await user.click(screen.getByRole('button', { name: '저장하기' }));
    expect(mocks.saveInterestsMutate).toHaveBeenLastCalledWith(
      { data: { categories: ['취업', 'IT/SW'], ...SURVEY_REST } },
      expect.anything(),
    );
  });

  it('한 섹션이라도 전부 해제하면 저장하기가 비활성화된다', async () => {
    mocks.interests = ['IT'];
    const user = userEvent.setup();

    renderInterestsPage();
    await user.click(screen.getByRole('button', { name: '공모전' }));

    expect(screen.getByRole('button', { name: '저장하기' })).toHaveProperty('disabled', true);
    expect(mocks.saveInterestsMutate).not.toHaveBeenCalled();
  });
});
