import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@emotion/react';
import { theme } from '@/styles/theme';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/common/Toast';
import AdminPortfolioBadgesRoute from '@/app/admin/(console)/portfolio-badges/page';

const review = vi.fn();
const certificates = vi.fn();
const url = 'https://example.org/' + 'a'.repeat(300);

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListAdminCertificates: (...args: unknown[]) => certificates(...args) ?? {},
    useVerifyCertificate: () => ({}),
    useListAdminPortfolioBadgeRequests: () => ({
      data: {
        status: 200,
        data: [url, 'javascript:alert(1)', 'https://', ''].map((url, index) => ({
          id: String(index),
          userId: 'user',
          url,
        })),
      },
    }),
    useReviewAdminPortfolioBadge: () => ({ mutate: review }),
  },
}));

afterEach(cleanup);

it.each([
  ['승인', 'approve'],
  ['거부', 'reject'],
])('상장 상태를 전환하고 원본 주소로 뱃지를 %s한다', (label, action) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <ThemeProvider theme={theme}>
          <AdminPortfolioBadgesRoute />
        </ThemeProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('tab', { name: '인증' }));
  expect(certificates).toHaveBeenLastCalledWith(
    expect.objectContaining({ status: 'verified' }),
    expect.anything(),
  );
  const link = screen.getByRole('link');
  expect(link.getAttribute('href')).toBe(url);
  expect(link.title).toBe(url);
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toContain('noopener');
  fireEvent.click(screen.getAllByRole('button', { name: label })[0]);
  expect(review).toHaveBeenCalledWith({ userId: 'user', data: { url, action } });
});
