import { ThemeProvider } from '@emotion/react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { AgreementsPage } from './AgreementsPage';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  mutate: vi.fn(),
  me: { role: 'user', onboardingSurvey: null, termsAgreements: null } as Record<string, unknown>,
}));

vi.mock('@/features/auth/AuthProvider', () => import('@/test/auth-mock'));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
  usePathname: () => '/onboarding/agreements',
}));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({}) }));
vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Logo: () => <div />,
}));
vi.mock('@semochal/api-client', () => ({
  generated: {
    useGetMyAuthInfo: () => ({ data: { status: 200, data: mocks.me }, isFetching: false }),
    useSaveTermsAgreements: () => ({ mutate: mocks.mutate, isPending: false }),
  },
}));

function renderPage() {
  return render(
    <ThemeProvider theme={theme}>
      <AgreementsPage />
    </ThemeProvider>,
  );
}

async function agree(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('checkbox', { name }));
  await user.click(screen.getByRole('button', { name: '동의합니다' }));
}

describe('AgreementsPage', () => {
  afterEach(cleanup);
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.me = { role: 'user', onboardingSurvey: null, termsAgreements: null };
  });

  it('requires reading and agreeing to both required documents before continuing', async () => {
    const user = userEvent.setup();
    renderPage();
    const submit = () => screen.getByRole('button', { name: '동의하고 시작하기' });
    expect((submit() as HTMLButtonElement).disabled).toBe(true);

    // 읽지 않은 항목은 체크 대신 전문 팝업이 열린다.
    const terms = screen.getByRole('checkbox', { name: '(필수) 이용약관 동의' });
    await user.click(terms);
    expect(terms.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('dialog', { name: '이용약관' })).not.toBeNull();
    await user.click(screen.getByRole('button', { name: '동의합니다' }));
    expect(terms.getAttribute('aria-checked')).toBe('true');
    expect((submit() as HTMLButtonElement).disabled).toBe(true);

    await agree(user, '(필수) 개인정보 수집·이용 동의');
    expect((submit() as HTMLButtonElement).disabled).toBe(false);

    await user.click(submit());
    expect(mocks.mutate).toHaveBeenCalledWith({ data: { agreements: ['terms', 'privacy'] } });
  });

  it('sends the optional marketing consent only when it was agreed', async () => {
    const user = userEvent.setup();
    renderPage();

    await agree(user, '(필수) 이용약관 동의');
    await agree(user, '(필수) 개인정보 수집·이용 동의');
    await agree(user, '(선택) 마케팅 정보 수신 동의');
    await user.click(screen.getByRole('button', { name: '동의하고 시작하기' }));

    expect(mocks.mutate).toHaveBeenCalledWith({
      data: { agreements: ['terms', 'privacy', 'marketing'] },
    });
  });

  it('opens the marketing consent document from 보기', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getAllByRole('button', { name: '보기' })[2]!);
    expect(screen.getByRole('dialog', { name: '마케팅 정보 수신 동의' })).not.toBeNull();
  });

  it('moves on to the survey once the required terms are already agreed', () => {
    mocks.me = {
      role: 'user',
      onboardingSurvey: null,
      termsAgreements: { terms: 'now', privacy: 'now' },
    };
    renderPage();
    expect(mocks.replace).toHaveBeenCalledWith('/onboarding/activity');
  });

  it('goes home when the survey is also done', () => {
    mocks.me = {
      role: 'user',
      onboardingSurvey: { interests: [] },
      termsAgreements: { terms: 'now', privacy: 'now' },
    };
    renderPage();
    expect(mocks.replace).toHaveBeenCalledWith('/');
  });
});
