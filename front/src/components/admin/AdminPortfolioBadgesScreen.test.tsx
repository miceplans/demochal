import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ThemeProvider } from '@emotion/react';
import { theme } from '@/styles/theme';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/common/Toast';
import AdminPortfolioBadgesRoute from '@/app/admin/(console)/portfolio-badges/page';

const params = new URLSearchParams();
vi.mock('next/navigation', () => ({ useSearchParams: () => params }));
const badges = vi.fn();
const review = vi.fn();
const certificates = vi.fn();
const url = 'https://example.org/' + 'a'.repeat(300);

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListAdminCertificates: (...args: unknown[]) => certificates(...args) ?? {},
    useVerifyCertificate: () => ({}),
    useListAdminPortfolioBadgeRequests: () => {
      badges();
      return {
        data: {
          status: 200,
          data: [url, 'javascript:alert(1)', 'https://', ''].map((url, index) => ({
            id: String(index),
            userId: 'user',
            url,
          })),
        },
      };
    },
    useReviewAdminPortfolioBadge: () => ({ mutate: review }),
  },
}));

afterEach(() => {
  cleanup();
  params.delete('tab');
  vi.clearAllMocks();
});

function page() {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <ThemeProvider theme={theme}>
          <AdminPortfolioBadgesRoute />
        </ThemeProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

it('기본 상장 메뉴에서만 상태를 조회하고 뱃지 메뉴로 이동하면 상장 오류와 필터를 숨긴다', () => {
  certificates.mockReturnValue({ isError: true });
  const view = render(page());
  expect(screen.getByRole('link', { name: '상장 인증', current: 'page' })).toBeTruthy();
  expect(screen.getByText(/인증 요청을 불러오지/)).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: '인증' }));
  expect(certificates).toHaveBeenLastCalledWith(
    expect.objectContaining({ status: 'verified' }),
    expect.anything(),
  );

  expect(badges).not.toHaveBeenCalled();
  const target = screen.getByRole('link', { name: '포트폴리오 뱃지' });
  expect(target.getAttribute('href')).toBe('?tab=badges');
  params.set('tab', 'badges');
  view.rerender(page());
  expect(screen.queryByRole('tablist')).toBeNull();
  expect(screen.queryByText(/인증 요청을 불러오지/)).toBeNull();
  expect(badges).toHaveBeenCalled();
  expect(screen.getByRole('link', { name: '상장 인증' }).getAttribute('href')).toBe(
    '?tab=certificates',
  );
});

it.each([
  ['승인', 'approve'],
  ['거부', 'reject'],
])('뱃지 메뉴에 직접 진입해 원본 주소로 뱃지를 %s한다', (label, action) => {
  params.set('tab', 'badges');
  render(page());
  expect(certificates).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: '포트폴리오 뱃지', current: 'page' })).toBeTruthy();
  const link = within(screen.getByRole('table')).getByRole('link');
  expect(link.getAttribute('href')).toBe(url);
  expect(link.title).toBe(url);
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toContain('noopener');
  fireEvent.click(screen.getAllByRole('button', { name: label })[0]);
  expect(review).toHaveBeenCalledWith({ userId: 'user', data: { url, action } });
});
