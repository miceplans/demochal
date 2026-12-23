import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@emotion/react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BizAdsPage } from './BizAdsPage';
import { theme } from '@/styles/theme';
import { toDateKey } from '@/lib/date';

type TestAd = {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  paidAmount: number;
  productId?: string;
  status: 'active' | 'paused' | 'preparing';
  imageUrl: string | null;
  imageFileId?: string;
  landingUrl?: string;
};

const mocks = vi.hoisted(() => ({
  ads: [] as TestAd[],
  createAd: vi.fn(),
  updateAd: vi.fn(),
  updateContent: vi.fn(),
  deleteAd: vi.fn(),
  routerPush: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  fetchMock: vi.fn(),
  requestPayment: vi.fn(),
  cancelOrder: vi.fn(),
  listAdProducts: vi.fn(),
  compressToWebP: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.routerPush }) }));

const products = [
  {
    id: 'hero',
    name: '홈 히어로 배너',
    placement: 'hero',
    dailyPrice: 100000,
    weeklyPrice: 600000,
    monthlyPrice: 2000000,
    reservedPeriods: [],
  },
  {
    id: 'gallery',
    name: '갤러리 노출',
    placement: 'gallery',
    dailyPrice: 50000,
    weeklyPrice: 300000,
    monthlyPrice: 1000000,
    reservedPeriods: [],
  },
  {
    id: 'recommend',
    name: 'AI 추천 맨 앞 공모전',
    placement: 'recommend',
    dailyPrice: 30000,
    weeklyPrice: 180000,
    monthlyPrice: 600000,
    reservedPeriods: [],
  },
];

const FUTURE = '2099-01-01T00:00:00.000Z';
const myChallenges = [
  { id: 'c-open', title: '접수 중 공모전', status: 'published', endDate: FUTURE },
  { id: 'c-draft', title: '임시 저장 공모전', status: 'draft', endDate: FUTURE },
  {
    id: 'c-private',
    title: '비공개 공모전',
    status: 'published',
    visibility: 'private',
    endDate: FUTURE,
  },
  { id: 'c-closed', title: '마감 공모전', status: 'published', endDate: '2020-01-01T00:00:00Z' },
];

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListMyAds: () => ({
      data: { status: 200, data: mocks.ads },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }),
    useUpdateAd: () => ({ mutateAsync: mocks.updateAd }),
    useDeleteAd: () => ({ mutateAsync: mocks.deleteAd }),
    useCreateAd: () => ({ mutateAsync: mocks.createAd }),
    useUpdateAdContent: () => ({ mutateAsync: mocks.updateContent }),
    useRequestPresignedUpload: () => ({
      mutateAsync: vi.fn(async () => ({
        data: { uploadUrl: 'https://upload.example', fileId: 'file-1' },
      })),
    }),
    useFinalizeUpload: () => ({
      mutateAsync: vi.fn(async () => ({ status: 201, data: { id: 'file-1', url: null } })),
    }),
    useCancelOrder: () => ({ mutateAsync: mocks.cancelOrder }),
    useListMyNotifications: () => ({ data: { data: [] } }),
    useListAdProducts: () => ({ data: { status: 200, data: products } }),
    listAdProducts: mocks.listAdProducts,
    getListMyAdsQueryKey: () => ['my-ads'],
    useGetAdReport: () => ({ data: undefined }),
    useGetChallenge: () => ({ data: undefined }),
    useListMyChallengesInfinite: () => ({
      data: { pages: [{ status: 200, data: { items: myChallenges, nextCursor: null } }] },
      isPending: false,
      isError: false,
      hasNextPage: false,
    }),
  },
}));

vi.mock('@/lib/image-compression', () => ({
  AD_IMAGE_PRESETS: {
    hero: { initialQuality: 0.8, maxSizeMB: 0.3, maxWidthOrHeight: 1920 },
    gallery: { initialQuality: 0.8, maxSizeMB: 0.15, maxWidthOrHeight: 900 },
  },
  CROPPED_AD_IMAGE_PRESETS: {
    hero: { initialQuality: 0.95, maxSizeMB: 1, maxWidthOrHeight: 2400 },
    gallery: { initialQuality: 0.95, maxSizeMB: 0.5, maxWidthOrHeight: 1200 },
  },
  compressToWebP: mocks.compressToWebP,
  formatBytes: (size: number) => `${size}B`,
}));

vi.mock('@/lib/api-error', () => ({
  apiErrorMessage: (_: unknown, fallback: string) => fallback,
}));

vi.mock('@/lib/kcp', () => ({ requestKcpNaverPayPayment: mocks.requestPayment }));

vi.mock('@/components/common/Toast', () => ({
  LOCAL_ERROR_TOAST_META: {},
  useToast: () => ({ success: mocks.toastSuccess, error: mocks.toastError }),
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

vi.mock('@/components/ads/AdPlacementPreview', () => ({
  AdPlacementPreview: ({
    onSelect,
    onImagePicked,
    processing,
    uploadedImages,
  }: {
    onSelect?: (placement: 'hero' | 'gallery' | 'recommend') => void;
    onImagePicked?: (placement: 'hero' | 'gallery', file: File) => void;
    processing?: boolean;
    uploadedImages?: Partial<Record<'hero' | 'gallery', string>>;
  }) => (
    <>
      <button type="button" onClick={() => onSelect?.('recommend')}>
        recommend 선택
      </button>
      {(['hero', 'gallery'] as const).map((placement) => (
        <span key={placement}>
          {uploadedImages?.[placement] ? (
            <span data-testid={`${placement}-uploaded-image`}>업로드된 이미지</span>
          ) : null}
          <button type="button" onClick={() => onSelect?.(placement)}>
            {placement} 선택
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() =>
              onImagePicked?.(placement, new File(['img'], 'ad.png', { type: 'image/png' }))
            }
          >
            {placement} 업로드
          </button>
        </span>
      ))}
    </>
  ),
}));

function renderPage(adId?: string) {
  const queryClient = new QueryClient();
  return render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <BizAdsPage adId={adId} />
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

const PAID_NO_IMAGE: TestAd = {
  id: 'ad-paid',
  productId: 'hero',
  title: '홈 히어로 배너',
  startDate: '2099-01-01T00:00:00.000Z',
  endDate: '2099-01-10T00:00:00.000Z',
  paidAmount: 1000000,
  status: 'active',
  imageUrl: null,
};

// 결제 완료 후 내용 등록: 관리 목록의 "이미지 등록" → 업로드 → 광고명 모달까지 연다.
async function openNameModalForPaidAd(link?: string) {
  fireEvent.click(await screen.findByRole('button', { name: '이미지 등록' }));
  fireEvent.click(screen.getByRole('button', { name: 'hero 업로드' }));
  await screen.findByRole('dialog', { name: '광고명' });
  fireEvent.change(screen.getByPlaceholderText('광고명을 입력해주세요'), {
    target: { value: '봄 이벤트' },
  });
  if (link !== undefined)
    fireEvent.change(screen.getByLabelText('광고 링크'), { target: { value: link } });
}

async function openPaymentForDraft(placement: 'hero' | 'gallery' = 'hero', link?: string) {
  fireEvent.click(screen.getByRole('button', { name: '광고 추가' }));
  fireEvent.click(screen.getByRole('button', { name: `${placement} 선택` }));
  fireEvent.click(screen.getByRole('button', { name: `${placement} 업로드` }));
  await screen.findByRole('dialog', { name: '광고명' });
  fireEvent.change(screen.getByPlaceholderText('광고명을 입력해주세요'), {
    target: { value: '봄 이벤트' },
  });
  if (link !== undefined)
    fireEvent.change(screen.getByLabelText('광고 링크'), { target: { value: link } });
  fireEvent.click(screen.getByRole('button', { name: '등록하기' }));
  await screen.findByRole('button', { name: '계약 신청' });
  agreePayment();
}

function agreePayment() {
  fireEvent.click(screen.getByRole('checkbox', { name: /주문 내용을 확인/ }));
}

async function startPayment(placement: 'hero' | 'gallery' = 'hero') {
  await openPaymentForDraft(placement);
  fireEvent.click(await screen.findByRole('button', { name: '계약 신청' }));
  await waitFor(() => expect(mocks.createAd).toHaveBeenCalled());
}

function resetMocks() {
  localStorage.clear();
  mocks.ads = [];
  mocks.createAd.mockReset();
  mocks.updateAd.mockReset();
  mocks.updateContent.mockReset();
  mocks.routerPush.mockReset();
  mocks.createAd.mockResolvedValue({
    status: 201,
    data: { paidAmount: 100000, order: { id: 'order-1', amount: 100000, name: '홈 히어로 배너' } },
  });
  mocks.updateContent.mockResolvedValue({});
  mocks.toastSuccess.mockReset();
  mocks.toastError.mockReset();
  mocks.fetchMock.mockReset();
  mocks.fetchMock.mockResolvedValue({ ok: true });
  mocks.requestPayment.mockReset();
  mocks.requestPayment.mockResolvedValue(true);
  mocks.cancelOrder.mockReset();
  mocks.cancelOrder.mockResolvedValue({});
  mocks.listAdProducts.mockReset();
  mocks.listAdProducts.mockResolvedValue({ data: products });
  mocks.compressToWebP.mockReset();
  mocks.compressToWebP.mockResolvedValue({
    file: new File(['webp'], 'ad.webp', { type: 'image/webp' }),
    previewUrl: 'blob:preview',
    originalSize: 1000,
    compressedSize: 500,
  });
  vi.stubGlobal('fetch', mocks.fetchMock);
}

describe('BizAdsPage 결제 단계 (이미지 업로드 → 광고명 → 결제)', () => {
  beforeEach(resetMocks);
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('상품을 선택하면 날짜·결제 전에 이미지와 광고명을 입력한다', async () => {
    renderPage();
    await openPaymentForDraft('hero', 'https://example.com/new');

    expect(screen.getByRole('button', { name: '계약 신청' })).toBeTruthy();
    // 주문 내용 확인·결제 동의를 끄면 계약 신청이 막힌다.
    agreePayment();
    expect((screen.getByRole('button', { name: '계약 신청' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    agreePayment();
    expect(mocks.createAd).not.toHaveBeenCalled();
    expect(mocks.requestPayment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '계약 신청' }));
    await waitFor(() => expect(mocks.createAd).toHaveBeenCalled());
    expect(mocks.createAd.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        productId: 'hero',
        title: '봄 이벤트',
        imageFileId: 'file-1',
        landingUrl: 'https://example.com/new',
        startDate: expect.any(String),
        period: 'day',
        expectedPrice: 100000,
      }),
    );
    expect(mocks.requestPayment).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: 'order-1', amount: 100000, flow: 'ad' }),
    );
  });

  it('AI 추천 맨 앞 광고는 접수 중인 내 공모전을 골라 이미지 없이 결제한다', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: '광고 추가' }));
    fireEvent.click(screen.getByRole('button', { name: 'recommend 선택' }));

    const dialog = await screen.findByRole('dialog', { name: '광고할 공모전' });
    // 게시 전·비공개·마감 공모전은 고를 수 없다.
    expect(within(dialog).getAllByRole('radio')).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole('radio', { name: '접수 중 공모전' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '기간 선택하기' }));

    await screen.findByText('접수 중 공모전');
    agreePayment();
    fireEvent.click(screen.getByRole('button', { name: '계약 신청' }));
    await waitFor(() => expect(mocks.createAd).toHaveBeenCalled());
    const { data } = mocks.createAd.mock.calls[0][0];
    expect(data).toMatchObject({
      productId: 'recommend',
      challengeId: 'c-open',
      title: '접수 중 공모전',
      period: 'day',
      expectedPrice: 30000,
    });
    expect(data).not.toHaveProperty('imageFileId');
  });

  it('결제창을 연 직후에는 결제가 확정되지 않았으므로 완료 화면으로 넘어가지 않는다', async () => {
    renderPage();
    await startPayment();

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: '계약 신청' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    expect(screen.queryByText('광고 계약 신청이 완료되었습니다')).toBeNull();
    expect(mocks.updateContent).not.toHaveBeenCalled();
  });

  it('결제창을 열 수 없으면 주문을 취소하고 오류를 표시한다', async () => {
    mocks.requestPayment.mockResolvedValue(false);
    renderPage();
    await startPayment();

    await waitFor(() => expect(mocks.cancelOrder).toHaveBeenCalledWith({ id: 'order-1' }));
    expect(mocks.toastError).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '광고 정보 수정' })).toBeTruthy();
    expect(localStorage.getItem('semochal:biz-ad-payment-draft:v1')).not.toBeNull();
  });

  it('결제 실패 후 광고 관리로 돌아와도 광고 draft를 복원해 재결제할 수 있다', async () => {
    localStorage.setItem(
      'semochal:biz-ad-payment-draft:v1',
      JSON.stringify({
        placement: 'hero',
        imageFileId: 'file-restored',
        title: '복원 광고',
        landingUrl: 'https://restored.example',
      }),
    );
    renderPage();

    const dialog = await screen.findByRole('dialog', { name: '광고명' });
    expect((within(dialog).getByLabelText('광고명') as HTMLInputElement).value).toBe('복원 광고');
    expect((within(dialog).getByLabelText('광고 링크') as HTMLInputElement).value).toBe(
      'https://restored.example',
    );
    fireEvent.click(screen.getByRole('button', { name: '등록하기' }));
    await screen.findByRole('button', { name: '계약 신청' });
    agreePayment();
    fireEvent.click(screen.getByRole('button', { name: '계약 신청' }));

    await waitFor(() => expect(mocks.createAd).toHaveBeenCalled());
    expect(mocks.createAd.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        title: '복원 광고',
        imageFileId: 'file-restored',
        landingUrl: 'https://restored.example',
      }),
    );
  });

  it('Toss SDK가 결제창 진입 중 예외를 던져도 예약 주문을 취소한다', async () => {
    mocks.requestPayment.mockRejectedValue(new Error('결제창이 차단되었습니다'));
    renderPage();
    await startPayment();

    await waitFor(() => expect(mocks.cancelOrder).toHaveBeenCalledWith({ id: 'order-1' }));
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('결제 모달에서 상품 설명 페이지 링크를 제공한다', async () => {
    renderPage();
    await openPaymentForDraft('hero');

    const link = await screen.findByRole('link', { name: /상품 설명/ });
    expect(link.getAttribute('href')).toBe('/advertising/products');
  });

  it('결제 모달에서 환불 정책 페이지 링크를 제공한다', async () => {
    renderPage();
    await openPaymentForDraft('hero');

    const refundLink = await screen.findByRole('link', { name: '환불 정책 >' });
    expect(refundLink.getAttribute('href')).toBe('/refund-policy');
  });

  it('기간 상품과 시작일을 고르면 정액 가격과 기간으로 신청한다', async () => {
    const start = new Date();
    start.setDate(start.getDate() + 1);
    renderPage();
    await openPaymentForDraft('hero');

    fireEvent.click(screen.getByRole('button', { name: /일주일\(7일\)/ }));
    const label = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(start);
    fireEvent.click(
      screen
        .getAllByRole('button')
        .find((button) => button.getAttribute('aria-label')?.includes(label)) as HTMLElement,
    );

    // 기간 버튼과 합계에 같은 가격이 보인다.
    expect(screen.getAllByText('600,000원')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: '계약 신청' }));
    await waitFor(() => expect(mocks.createAd).toHaveBeenCalled());
    expect(mocks.createAd.mock.calls[0][0].data).toMatchObject({
      startDate: toDateKey(start),
      period: 'week',
      expectedPrice: 600000,
    });
  });

  it('공모전 마감 전에 끝낼 수 없는 기간은 고를 수 없다', async () => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 10);
    const original = myChallenges[0]!.endDate;
    myChallenges[0]!.endDate = soon.toISOString();
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: '광고 추가' }));
    fireEvent.click(screen.getByRole('button', { name: 'recommend 선택' }));
    const dialog = await screen.findByRole('dialog', { name: '광고할 공모전' });
    fireEvent.click(within(dialog).getByRole('radio', { name: '접수 중 공모전' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '기간 선택하기' }));

    const month = await screen.findByRole('button', { name: /한 달/ });
    expect((month as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /일주일/ }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    myChallenges[0]!.endDate = original;
  });

  it('SNS·블로그 홍보를 고르면 옵션 가격을 더하고 자료 보낼 이메일을 안내한다', async () => {
    renderPage();
    await openPaymentForDraft('hero');

    fireEvent.click(screen.getByRole('checkbox', { name: /SNS 홍보 추가/ }));
    expect(screen.getByText('400,000원')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /블로그 홍보 추가/ }));
    expect(screen.getByText('500,000원')).toBeTruthy();
    expect(screen.getAllByText(/mice@miceplans\.com으로 보내 주세요/)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: '계약 신청' }));
    await waitFor(() => expect(mocks.createAd).toHaveBeenCalled());
    expect(mocks.createAd.mock.calls[0][0].data).toMatchObject({
      snsPromotion: true,
      blogPromotion: true,
      expectedPrice: 500000,
    });
  });

  it('가격이 0인 기간은 고를 수 없다', async () => {
    const recommend = products[2]!;
    const original = recommend.weeklyPrice;
    recommend.weeklyPrice = 0;
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: '광고 추가' }));
    fireEvent.click(screen.getByRole('button', { name: 'recommend 선택' }));
    const dialog = await screen.findByRole('dialog', { name: '광고할 공모전' });
    fireEvent.click(within(dialog).getByRole('radio', { name: '접수 중 공모전' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '기간 선택하기' }));

    const week = await screen.findByRole('button', { name: /일주일/ });
    expect((week as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /한 달/ }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    recommend.weeklyPrice = original;
  });

  it('상품을 선택하면 결제 전에 이미지를 업로드할 수 있다', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: '광고 추가' }));
    fireEvent.click(screen.getByRole('button', { name: 'hero 선택' }));
    fireEvent.click(screen.getByRole('button', { name: 'hero 업로드' }));

    expect(await screen.findByRole('dialog', { name: '광고명' })).toBeTruthy();
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('새 등록을 시작한 뒤 늦게 완료된 상품 조회가 결제 모달을 다시 열지 않는다', async () => {
    let resolveProducts: ((value: { data: typeof products }) => void) | undefined;
    mocks.listAdProducts.mockImplementationOnce(
      () => new Promise<{ data: typeof products }>((resolve) => (resolveProducts = resolve)),
    );
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: '광고 추가' }));
    fireEvent.click(screen.getByRole('button', { name: 'hero 선택' }));
    fireEvent.click(screen.getByRole('button', { name: 'hero 업로드' }));
    await screen.findByRole('dialog', { name: '광고명' });
    fireEvent.change(screen.getByPlaceholderText('광고명을 입력해주세요'), {
      target: { value: '봄 이벤트' },
    });
    fireEvent.click(screen.getByRole('button', { name: '등록하기' }));
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    fireEvent.click(screen.getByRole('button', { name: '광고 관리로 돌아가기' }));
    fireEvent.click(screen.getByRole('button', { name: '광고 추가' }));

    resolveProducts?.({ data: products });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: '광고 계약 신청' })).toBeNull(),
    );
  });

  it('새 등록을 시작한 뒤 늦게 완료된 이미지 업로드가 이전 상태를 되살리지 않는다', async () => {
    mocks.ads = [PAID_NO_IMAGE];
    let resolveCompression:
      | ((value: {
          file: File;
          previewUrl: string;
          originalSize: number;
          compressedSize: number;
        }) => void)
      | undefined;
    mocks.compressToWebP.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCompression = resolve;
        }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '이미지 등록' }));
    fireEvent.click(screen.getByRole('button', { name: 'hero 업로드' }));
    fireEvent.click(screen.getByRole('button', { name: '광고 관리로 돌아가기' }));
    fireEvent.click(screen.getByRole('button', { name: '광고 추가' }));

    resolveCompression?.({
      file: new File(['webp'], 'ad.webp', { type: 'image/webp' }),
      previewUrl: 'blob:late-preview',
      originalSize: 1000,
      compressedSize: 500,
    });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '광고명' })).toBeNull());
    expect(screen.queryByTestId('hero-uploaded-image')).toBeNull();
  });
});

describe('BizAdsPage 결제 완료 후 이미지·광고명 등록', () => {
  beforeEach(() => {
    resetMocks();
    mocks.ads = [PAID_NO_IMAGE];
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('결제는 됐지만 이미지가 없는 광고는 등록 필요로 표시된다', () => {
    renderPage();
    expect(screen.getByText('이미지 등록 필요')).toBeTruthy();
  });

  it('hero·gallery 밖 상품의 이미지 없는 광고에는 등록 버튼을 표시하지 않는다', () => {
    mocks.ads = [{ ...PAID_NO_IMAGE, id: 'ad-team', productId: 'team' }];
    renderPage();

    expect(screen.queryByRole('button', { name: '이미지 등록' })).toBeNull();
    expect(screen.queryByText('이미지 등록 필요')).toBeNull();
  });

  it('이미지를 올리고 광고명을 입력하면 해당 광고에 내용이 등록된다', async () => {
    renderPage();
    await openNameModalForPaidAd('https://example.com/hero');

    fireEvent.click(screen.getByRole('button', { name: '등록하기' }));

    await waitFor(() => expect(mocks.updateContent).toHaveBeenCalledTimes(1));
    expect(mocks.updateContent).toHaveBeenCalledWith({
      id: 'ad-paid',
      data: {
        imageFileId: 'file-1',
        title: '봄 이벤트',
        landingUrl: 'https://example.com/hero',
      },
    });
    expect(mocks.createAd).not.toHaveBeenCalled();
    expect(mocks.requestPayment).not.toHaveBeenCalled();
  });

  it('링크가 비어 있거나 공백만 있으면 landingUrl 없이 등록된다', async () => {
    renderPage();
    await openNameModalForPaidAd('   ');

    fireEvent.click(screen.getByRole('button', { name: '등록하기' }));

    await waitFor(() => expect(mocks.updateContent).toHaveBeenCalled());
    expect(mocks.updateContent.mock.calls[0][0].data.landingUrl).toBeUndefined();
  });

  it('http(s)가 아닌 링크는 거부되고 등록되지 않는다', async () => {
    renderPage();
    await openNameModalForPaidAd('javascript:alert(1)');

    fireEvent.click(screen.getByRole('button', { name: '등록하기' }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(mocks.updateContent).not.toHaveBeenCalled();
  });

  it('유효한 링크는 앞뒤 공백을 제거하고, 대소문자가 섞인 HTTP 스킴도 허용한다', async () => {
    renderPage();
    await openNameModalForPaidAd('  HTTPS://Example.com/path  ');

    fireEvent.click(screen.getByRole('button', { name: '등록하기' }));

    await waitFor(() => expect(mocks.updateContent).toHaveBeenCalled());
    expect(mocks.updateContent.mock.calls[0][0].data.landingUrl).toBe('HTTPS://Example.com/path');
  });

  it('등록에 실패하면 오류를 표시하고 목록으로 돌아가지 않는다', async () => {
    mocks.updateContent.mockRejectedValue(new Error('결제가 완료된 광고만'));
    renderPage();
    await openNameModalForPaidAd();

    fireEvent.click(screen.getByRole('button', { name: '등록하기' }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(mocks.toastSuccess).not.toHaveBeenCalledWith('광고가 등록되었습니다.');
  });

  it('광고 추가를 다시 시작하면 이전 업로드 상태를 초기화한다', async () => {
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    renderPage();
    await openNameModalForPaidAd();

    fireEvent.change(screen.getByPlaceholderText('광고명을 입력해주세요'), {
      target: { value: '이전 광고명' },
    });
    fireEvent.change(screen.getByLabelText('광고 링크'), {
      target: { value: 'https://previous.example' },
    });
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    fireEvent.click(screen.getByRole('button', { name: '광고 관리로 돌아가기' }));

    fireEvent.click(screen.getByRole('button', { name: '광고 추가' }));

    expect(screen.queryByTestId('hero-uploaded-image')).toBeNull();
    expect(screen.queryByRole('dialog', { name: '광고명' })).toBeNull();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview');

    fireEvent.click(screen.getByRole('button', { name: '광고 관리로 돌아가기' }));
    fireEvent.click(screen.getByRole('button', { name: '이미지 등록' }));
    fireEvent.click(screen.getByRole('button', { name: 'hero 업로드' }));
    const nameDialog = await screen.findByRole('dialog', { name: '광고명' });
    expect((within(nameDialog).getByLabelText('광고명') as HTMLInputElement).value).toBe('');
    expect((within(nameDialog).getByLabelText('광고 링크') as HTMLInputElement).value).toBe('');
    revokeObjectURL.mockRestore();
  });
});

describe('BizAdsPage 목록 → 광고별 상세', () => {
  const HERO: TestAd = {
    ...PAID_NO_IMAGE,
    id: 'ad-hero',
    title: '히어로 광고',
    imageUrl: 'https://cdn.example.com/hero.webp',
    imageFileId: 'file-hero',
    landingUrl: 'https://example.com/hero',
  };
  const GALLERY: TestAd = {
    ...HERO,
    id: 'ad-gallery',
    productId: 'gallery',
    title: '갤러리 광고',
    imageUrl: 'https://cdn.example.com/gallery.webp',
    imageFileId: 'file-gallery',
  };

  beforeEach(() => {
    resetMocks();
    mocks.ads = [HERO, GALLERY];
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('목록은 광고마다 상세 링크를 보여준다', () => {
    renderPage();

    expect(screen.getByRole('link', { name: '히어로 광고' }).getAttribute('href')).toBe(
      '/ads/ad-hero',
    );
    expect(screen.getByRole('link', { name: '갤러리 광고' }).getAttribute('href')).toBe(
      '/ads/ad-gallery',
    );
    expect(screen.queryByRole('heading', { name: '현재 나의 광고' })).toBeNull();
  });

  it('상세는 선택한 광고만 보여주고 새 광고 신청 버튼을 두지 않는다', () => {
    renderPage('ad-gallery');

    expect(screen.getByRole('heading', { name: '현재 나의 광고' })).toBeTruthy();
    expect((screen.getByAltText('갤러리 광고') as HTMLImageElement).src).toBe(GALLERY.imageUrl);
    expect(screen.queryByText('히어로 광고')).toBeNull();
    expect(screen.queryByRole('button', { name: '광고 추가' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '리포트 보기' }));
    expect(mocks.routerPush).toHaveBeenCalledWith('/reports?adId=ad-gallery');
  });

  it('수정하기는 새 계약 없이 기존 이미지로 광고명·링크를 바꾼다', async () => {
    renderPage('ad-hero');
    fireEvent.click(screen.getByRole('button', { name: '수정하기' }));

    const dialog = await screen.findByRole('dialog', { name: '광고명' });
    expect((within(dialog).getByLabelText('광고명') as HTMLInputElement).value).toBe('히어로 광고');
    fireEvent.change(within(dialog).getByLabelText('광고명'), { target: { value: '새 이름' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '등록하기' }));

    await waitFor(() =>
      expect(mocks.updateContent).toHaveBeenCalledWith({
        id: 'ad-hero',
        data: {
          imageFileId: 'file-hero',
          title: '새 이름',
          landingUrl: 'https://example.com/hero',
        },
      }),
    );
    expect(mocks.createAd).not.toHaveBeenCalled();
    expect(mocks.requestPayment).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: '현재 나의 광고' })).toBeTruthy();
  });

  it('수정 중 이미지를 바꿔도 기존 광고명·링크를 유지한다', async () => {
    renderPage('ad-hero');
    fireEvent.click(screen.getByRole('button', { name: '수정하기' }));
    fireEvent.click(await screen.findByRole('button', { name: '취소' }));
    fireEvent.click(screen.getByRole('button', { name: 'hero 업로드' }));
    const dialog = await screen.findByRole('dialog', { name: '광고명' });
    fireEvent.click(within(dialog).getByRole('button', { name: '등록하기' }));

    await waitFor(() =>
      expect(mocks.updateContent).toHaveBeenCalledWith({
        id: 'ad-hero',
        data: {
          imageFileId: 'file-1',
          title: '히어로 광고',
          landingUrl: 'https://example.com/hero',
        },
      }),
    );
  });

  it('결제 전 광고는 수정할 수 없다', () => {
    mocks.ads = [{ ...HERO, status: 'preparing' }];
    renderPage('ad-hero');

    expect((screen.getByRole('button', { name: '수정하기' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('상세에서는 남아 있는 새 광고 결제 초안을 복원하지 않는다', async () => {
    localStorage.setItem(
      'semochal:biz-ad-payment-draft:v1',
      JSON.stringify({ placement: 'hero', imageFileId: 'file-x', title: '초안' }),
    );
    renderPage('ad-hero');
    await Promise.resolve();

    expect(screen.queryByRole('dialog', { name: '광고명' })).toBeNull();
    expect(screen.getByRole('heading', { name: '현재 나의 광고' })).toBeTruthy();
  });

  it('없는 광고면 안내와 목록으로 돌아가는 버튼을 보여준다', () => {
    renderPage('unknown');

    expect(screen.getByText('광고를 찾을 수 없어요.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '광고 관리로 돌아가기' }));
    expect(mocks.routerPush).toHaveBeenCalledWith('/ads');
  });

  it('광고가 없으면 목록에 안내 문구를 표시한다', () => {
    mocks.ads = [];
    renderPage();

    expect(screen.getByText('등록된 광고가 없어요. 광고를 추가해보세요.')).toBeTruthy();
  });
});

describe('BizAdsPage 광고 관리 목록 작업 버튼', () => {
  beforeEach(() => {
    mocks.ads = [
      {
        id: 'ad-active',
        title: '진행중 광고',
        startDate: '2026-10-01',
        endDate: '2026-11-01',
        paidAmount: 100000,
        status: 'active',
        imageUrl: 'https://cdn.example.com/ad.webp',
      },
      {
        id: 'ad-paused',
        title: '중단 광고',
        startDate: '2026-10-01',
        endDate: '2026-11-01',
        paidAmount: 100000,
        status: 'paused',
        imageUrl: null,
      },
    ];
    mocks.routerPush.mockReset();
    mocks.updateAd.mockReset();
    mocks.updateAd.mockResolvedValue({ status: 200 });
    mocks.deleteAd.mockReset();
    mocks.deleteAd.mockResolvedValue({ status: 200 });
    mocks.toastSuccess.mockReset();
  });

  afterEach(() => cleanup());

  it('결제 대기 광고만 삭제할 수 있다', async () => {
    mocks.ads.push({
      id: 'ad-pending',
      title: '대기 광고',
      startDate: '2026-10-01',
      endDate: '2026-11-01',
      paidAmount: 100000,
      status: 'preparing',
      imageUrl: null,
    });
    renderPage();

    const deleteButtons = screen.getAllByRole('button', { name: '삭제' });
    expect(deleteButtons).toHaveLength(1);
    fireEvent.click(deleteButtons[0]);

    expect(mocks.deleteAd).toHaveBeenCalledWith({ id: 'ad-pending' });
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('결제 대기 광고를 삭제했습니다.'),
    );
  });

  it('리포트 버튼은 해당 광고의 기존 리포트 경로로 이동한다', () => {
    renderPage();

    fireEvent.click(screen.getAllByRole('button', { name: '리포트' })[0]);

    expect(mocks.routerPush).toHaveBeenCalledWith('/reports?adId=ad-active');
  });

  it('리포트 버튼은 파란색 fill과 흰색 글자(primary 톤)로 표시된다', () => {
    renderPage();

    const reportButtons = screen.getAllByRole('button', { name: '리포트' });
    expect(reportButtons).toHaveLength(2);
    for (const button of reportButtons) {
      const style = getComputedStyle(button);
      expect(['#006fff', 'rgb(0, 111, 255)']).toContain(style.backgroundColor);
      expect(['#ffffff', 'rgb(255, 255, 255)']).toContain(style.color);
      expect(['#006fff', 'rgb(0, 111, 255)']).toContain(style.borderColor);
    }
  });

  it('진행중 광고만 중단할 수 있고, 요청 중에는 처리 상태를 표시한다', async () => {
    let resolvePause: (() => void) | undefined;
    mocks.updateAd.mockImplementation(
      () => new Promise<void>((resolve) => (resolvePause = resolve)),
    );
    renderPage();

    const pauseButtons = screen.getAllByRole('button', { name: '중단' });
    expect((pauseButtons[0] as HTMLButtonElement).disabled).toBe(false);
    expect((pauseButtons[1] as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(pauseButtons[0]);
    expect((screen.getByRole('button', { name: '처리 중…' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(mocks.updateAd).toHaveBeenCalledWith({ id: 'ad-active', data: { status: 'paused' } });

    resolvePause?.();
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('광고를 중단했습니다.'));
  });

  it('이미지를 아직 등록하지 않은 광고는 중단할 수 없다(등록 진입점 유지)', () => {
    mocks.ads = [{ ...PAID_NO_IMAGE, id: 'ad-no-image' }];
    renderPage();

    expect((screen.getByRole('button', { name: '중단' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('이미지 등록 필요')).toBeTruthy();
  });
});
