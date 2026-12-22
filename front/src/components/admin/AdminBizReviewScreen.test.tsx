import { ThemeProvider } from '@emotion/react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { AdminBizReviewScreen } from './AdminBizReviewScreen';

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListAdminBusinesses: () => ({
      data: {
        data: {
          stats: [],
          items: [
            { id: '1', org: '번호 있는 기관', bizNumber: '110-81-12345' },
            { id: '2', org: '번호 없는 기관', bizNumber: '-' },
          ],
        },
      },
    }),
  },
}));

afterEach(cleanup);

describe('AdminBizReviewScreen 사업자 번호', () => {
  it('뒤 5자리를 가리고 원문은 호버/포커스용으로 두며, 번호가 없으면 -로 보여준다', () => {
    render(
      <ThemeProvider theme={theme}>
        <AdminBizReviewScreen />
      </ThemeProvider>,
    );

    expect(document.querySelectorAll('.nm')).toHaveLength(1);
    expect(document.querySelector('.nm-masked')?.textContent).toBe('110-81-*****');
    expect(document.querySelector('.nm-real')?.textContent).toBe('110-81-12345');
    expect(screen.getByText('-')).toBeTruthy();
  });
});
