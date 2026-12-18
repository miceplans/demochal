import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BizProfileEditPage } from './BizProfileEditPage';

const mocks = vi.hoisted(() => {
  const business = {
    id: 'business-1',
    name: '세모챌',
    address: '서울특별시',
    phone: '02-0000-0000',
    email: 'biz@example.com',
    mapLatitude: 37.5665,
    mapLongitude: 126.978,
  };
  return {
    business,
    updateBusiness: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
  };
});

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('@semochal/api-client', () => ({
  getApiErrorMessage: (error: unknown) => (error instanceof Error ? error.message : undefined),
  generated: {
    useFindMyBusiness: () => ({
      data: { status: 200, data: mocks.business },
      isError: false,
      isPending: false,
    }),
    useGetFile: () => ({ data: undefined }),
    useRequestPresignedUpload: () => ({ mutateAsync: vi.fn() }),
    useFinalizeUpload: () => ({ mutateAsync: vi.fn() }),
    useUpdateBusiness: () => ({ mutateAsync: mocks.updateBusiness, isPending: false }),
    getFindMyBusinessQueryKey: () => ['business'],
  },
}));
vi.mock('@/components/biz/BizShell', () => ({
  BizContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  OutlineButton: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button {...props}>{children}</button>
  ),
  PrimaryButton: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button {...props}>{children}</button>
  ),
  useBizHref: () => (path: string) => path,
}));
vi.mock('@/components/biz/BizOrgProfile', () => ({
  BizOrgProfile: ({
    name,
    address,
    phone,
    email,
  }: {
    name?: React.ReactNode;
    address?: React.ReactNode;
    phone?: React.ReactNode;
    email?: React.ReactNode;
  }) => (
    <div>
      {name}
      {address}
      {phone}
      {email}
    </div>
  ),
}));
vi.mock('@/components/common/Toast', () => ({
  useToast: () => ({ success: mocks.toastSuccess, error: mocks.toastError }),
}));

describe('BizProfileEditPage', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // 저장 성공 후 페이지 이동(window.location.href 할당)이 jsdom 에러를 내지 않게 스텁한다.
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: '' },
    });
  });

  it('renders every profile field with a visible default border', () => {
    render(<BizProfileEditPage />);

    for (const label of ['기업명', '주소', '전화번호', '이메일']) {
      const field = screen.getByLabelText(label);
      expect(getComputedStyle(field).borderColor).not.toBe('transparent');
    }
  });

  it('지도 위치 지정 UI(주소 검색·현재 위치)를 보여주지 않고 저장에 좌표를 보내지 않는다', async () => {
    mocks.updateBusiness.mockResolvedValue({ status: 200, data: {} });
    const user = userEvent.setup();
    render(<BizProfileEditPage />);
    expect(screen.queryByText('지도 위치')).toBeNull();
    expect(screen.queryByRole('button', { name: '현재 위치 사용' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(mocks.updateBusiness).toHaveBeenCalled());
    const body = mocks.updateBusiness.mock.calls[0]![0].data as Record<string, unknown>;
    expect(body).not.toHaveProperty('mapLatitude');
    expect(body).not.toHaveProperty('mapLongitude');
  });

  describe('form draft', () => {
    const DRAFT_KEY = 'semochal:form-draft:v1:biz-profile:business-1';
    const seedDraft = (value: unknown) =>
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ value, savedAt: Date.now() }));

    it('복원된 초안이 서버값보다 우선한다', () => {
      seedDraft({
        name: '초안 기업',
        address: '부산광역시 해울대구',
        phone: '051-000-0000',
        email: 'draft@example.com',
      });
      render(<BizProfileEditPage />);

      expect((screen.getByLabelText('기업명') as HTMLInputElement).value).toBe('초안 기업');
      expect((screen.getByLabelText('주소') as HTMLInputElement).value).toBe('부산광역시 해울대구');
      expect((screen.getByLabelText('전화번호') as HTMLInputElement).value).toBe('051-000-0000');
      expect((screen.getByLabelText('이메일') as HTMLInputElement).value).toBe('draft@example.com');
    });

    it('손대지 않은 폼은 초안을 남기지 않는다', () => {
      vi.useFakeTimers();
      try {
        render(<BizProfileEditPage />);
        act(() => {
          vi.advanceTimersByTime(1000);
        });
        expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it('편집 내용이 초안으로 저장되고 저장 성공 시 지워진다', async () => {
      mocks.updateBusiness.mockResolvedValue({ status: 200, data: {} });
      const user = userEvent.setup();
      render(<BizProfileEditPage />);

      fireEvent.change(screen.getByLabelText('기업명'), { target: { value: '바뀐 기업' } });
      await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull(), {
        timeout: 2500,
      });
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY)!) as {
        value: Record<string, unknown>;
      };
      // 텍스트 필드만 저장한다 — 이미지 파일 id는 초안에 포함되지 않는다.
      expect(draft.value).toEqual({
        name: '바뀐 기업',
        address: '서울특별시',
        phone: '02-0000-0000',
        email: 'biz@example.com',
      });

      await user.click(screen.getByRole('button', { name: '저장' }));

      await waitFor(() => expect(mocks.updateBusiness).toHaveBeenCalled());
      await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toBeNull());
    });

    it('저장 성공 후 디바운스가 남아 있어도 지워진 초안이 다시 생기지 않는다', async () => {
      mocks.updateBusiness.mockResolvedValue({ status: 200, data: {} });
      const user = userEvent.setup();
      render(<BizProfileEditPage />);

      // 마지막 입력의 디바운스(500ms)가 끝나기 전에 바로 저장한다.
      fireEvent.change(screen.getByLabelText('기업명'), { target: { value: '바뀐 기업' } });
      await user.click(screen.getByRole('button', { name: '저장' }));

      await waitFor(() => expect(mocks.updateBusiness).toHaveBeenCalled());
      expect(localStorage.getItem(DRAFT_KEY)).toBeNull();

      // 디바운스 시간이 지나도 지워진 초안이 다시 생기지 않는다.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 800));
      });
      expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    });

    it('저장 실패 시 초안을 지우지 않는다', async () => {
      mocks.updateBusiness.mockRejectedValue(new Error('save failed'));
      const user = userEvent.setup();
      render(<BizProfileEditPage />);

      fireEvent.change(screen.getByLabelText('기업명'), { target: { value: '바뀐 기업' } });
      await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull(), {
        timeout: 2500,
      });

      await user.click(screen.getByRole('button', { name: '저장' }));

      await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
      expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull();
    });
  });
});
