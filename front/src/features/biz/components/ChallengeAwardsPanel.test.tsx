import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@emotion/react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { ChallengeAwardsPanel } from './ChallengeAwardsPanel';

const mocks = vi.hoisted(() => ({
  awards: [] as Array<Record<string, unknown>>,
  create: vi.fn(),
  remove: vi.fn(),
  success: vi.fn(),
}));

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListMyChallengeAwards: () => ({ data: { status: 200, data: mocks.awards } }),
    useCreateChallengeAward: () => ({ mutateAsync: mocks.create, isPending: false }),
    useDeleteChallengeAward: () => ({ mutateAsync: mocks.remove, isPending: false }),
    getListMyChallengeAwardsQueryKey: (id: string) => ['myAwards', id],
    getListChallengeAwardsQueryKey: (id: string) => ['awards', id],
  },
}));

vi.mock('@/components/common/Toast', () => ({
  useToast: () => ({ success: mocks.success, error: vi.fn() }),
}));

function renderPanel() {
  render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={new QueryClient()}>
        <ChallengeAwardsPanel challengeId="c1" />
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('ChallengeAwardsPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.awards = [];
  });

  it('시상명과 수상자를 입력해 수상작을 등록한다', async () => {
    mocks.create.mockResolvedValue({ status: 201, data: {} });
    renderPanel();

    fireEvent.change(screen.getByPlaceholderText('예: 대상'), { target: { value: ' 대상 ' } });
    fireEvent.change(screen.getByPlaceholderText('예: 팀 세모'), { target: { value: '팀 세모' } });
    fireEvent.click(screen.getByRole('button', { name: '수상작 등록' }));

    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith({
        id: 'c1',
        data: { rank: '대상', winnerName: '팀 세모' },
      }),
    );
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('수상작을 등록했어요'));
  });

  it('등록된 수상작을 삭제한다', async () => {
    mocks.awards = [{ id: 'a1', rank: '대상', winnerName: '팀 세모' }];
    mocks.remove.mockResolvedValue({ status: 200, data: { deleted: true } });
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: '삭제' }));

    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith({ id: 'c1', awardId: 'a1' }));
  });
});
