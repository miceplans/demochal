import type { ReactElement } from 'react';
import { ThemeProvider } from '@emotion/react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { BizApplicationsPage } from './BizApplicationsPage';
import { BizApplicationsResponsesPage } from './BizApplicationsResponsesPage';

const application = (id: string, status: string, applicantName: string) => ({
  id,
  challengeId: 'c-1',
  challengeTitle: '해커톤',
  userId: `user-${id}`,
  applicantName,
  status,
  createdAt: '2026-10-01T00:00:00Z',
  teammates: [],
  evaluation: 'undecided',
  formAnswers: [{ questionId: 'q1', title: '지원 동기', type: 'long', value: `${id} 답변` }],
});

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListMyChallengesInfinite: () => ({ data: { pages: [] }, isPending: false }),
    useListManagedApplications: () => ({
      data: {
        status: 200,
        data: [
          application('app-1', 'reviewing', '신청자A'),
          application('app-2', 'accepted', '신청자B'),
        ],
      },
      isPending: false,
      isError: false,
    }),
    useUpdateApplication: () => ({ mutateAsync: vi.fn() }),
    getListManagedApplicationsQueryKey: () => ['applications'],
  },
}));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('@/components/common/Toast', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('@/components/biz/BizShell', async () => {
  const { default: styled } = await import('@emotion/styled');
  return {
    BizContent: styled.div({}),
    StatBox: styled.div({}),
    OutlineButton: styled.button({}),
    useBizHref: () => (path: string) => `/biz${path}`,
  };
});
afterEach(cleanup);
const renderPage = (page: ReactElement) =>
  render(<ThemeProvider theme={theme}>{page}</ThemeProvider>);

describe('신청자 응답', () => {
  it('요약 카드는 상태별 응답 목록 페이지로 연결된다', () => {
    renderPage(<BizApplicationsPage />);
    expect(screen.getByRole('link', { name: /전체 응답 수/ }).getAttribute('href')).toBe(
      '/biz/applications/responses/all',
    );
    expect(screen.getByRole('link', { name: /검토 중/ }).getAttribute('href')).toBe(
      '/biz/applications/responses/reviewing',
    );
  });

  it('응답 목록 페이지는 해당 상태의 지원서만 보여주고 응답을 연다', async () => {
    renderPage(<BizApplicationsResponsesPage statKey="accepted" />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('선정 (1)');
    expect(screen.getByText('신청자B')).toBeTruthy();
    expect(screen.queryByText('신청자A')).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'app-2 신청서 응답 보기' }));
    expect(screen.getByText('app-2 답변')).toBeTruthy();
  });

  it('전체 페이지는 모든 지원서를 보여준다', () => {
    renderPage(<BizApplicationsResponsesPage statKey="all" />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('전체 응답 (2)');
  });
});
