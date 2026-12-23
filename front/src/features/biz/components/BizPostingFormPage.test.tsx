import { ThemeProvider } from '@emotion/react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { BizPostingEditPage, BizPostingFormPage, normalizeFontTags } from './BizPostingFormPage';

// #1372 공모전 분야 12개(순서 포함).
const FIELD_CATEGORIES = [
  'IT/과학',
  '기획/아이디어',
  '창업/취업',
  '광고/마케팅',
  '미디어/콘텐츠',
  '디자인/예술',
  '문학/학술',
  '스포츠/e-스포츠',
  '생활/사회',
  '글로벌/어린이',
  '대외활동',
  '강연/교육',
];

const renderForm = () =>
  render(
    <ThemeProvider theme={theme}>
      <BizPostingFormPage />
    </ThemeProvider>,
  );

const renderEditPage = () =>
  render(
    <ThemeProvider theme={theme}>
      <BizPostingEditPage />
    </ThemeProvider>,
  );

// form-draft.ts의 PREFIX + BizPostingFormPage가 넘기는 키.
const DRAFT_KEY = 'semochal:form-draft:v1:posting:new';
// 수정 페이지 키 — 아래 next/navigation 모의의 useParams id('edit-1')와 맞춘다.
const EDIT_DRAFT_KEY = 'semochal:form-draft:v1:posting:edit:edit-1';

// 임시 저장본이 있으면 진입 시 뜨는 모달에서 불러오기를 고른다.
async function restoreDraft() {
  fireEvent.click(await screen.findByRole('button', { name: '불러오기' }));
}

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  push: vi.fn(),
  invalidateQueries: vi.fn(),
  requestUpload: vi.fn(),
  finalizeUpload: vi.fn(),
  fetchMock: vi.fn(),
  recommendPosterCrop: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  challenge: undefined as unknown as Record<string, unknown>,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, back: vi.fn() }),
  useParams: () => ({ id: 'edit-1' }),
}));
vi.mock('@/components/biz/BizShell', () => ({
  BizContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  useBizHref: () => (path: string) => path,
}));
vi.mock('@/components/common/Toast', () => ({
  LOCAL_ERROR_TOAST_META: { localErrorToast: true },
  useToast: () => ({ success: mocks.toastSuccess, error: mocks.toastError }),
}));
vi.mock('@semochal/api-client', () => ({
  generated: {
    useCreateChallenge: () => ({ mutateAsync: mocks.create }),
    useGetMyChallenge: () => ({
      data: { status: 200, data: mocks.challenge },
      isPending: false,
      refetch: vi.fn(),
    }),
    useUpdateChallenge: () => ({ mutateAsync: mocks.update }),
    getGetMyChallengeQueryKey: (id: string) => ['my-challenge', id],
    getListMyChallengesQueryKey: () => ['my-challenges'],
    getListMyChallengesInfiniteQueryKey: () => ['infinite', 'my-challenges'],
    useFindMyBusiness: () => ({
      data: { status: 200, data: { id: 'biz-1' } },
      isPending: false,
      isError: false,
    }),
    // useFileUpload(@/lib/upload)가 쓰는 업로드 mutation — 테스트는 요청 본문/응답 본문만 다룬다.
    useRequestPresignedUpload: () => ({
      mutateAsync: async ({ data }: { data: unknown }) => ({
        status: 201,
        data: await mocks.requestUpload(data),
      }),
    }),
    useFinalizeUpload: () => ({
      mutateAsync: async ({ id }: { id: string }) => ({
        status: 201,
        data: (await mocks.finalizeUpload(id)) ?? {},
      }),
    }),
  },
}));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));
// 실제 OCR 엔진(tesseract.js)이 테스트에서 돌지 않게 막고, 반환값으로 자동 추천 흐름을 제어한다.
vi.mock('@/lib/poster-ocr', () => ({
  recommendPosterCropPosition: mocks.recommendPosterCrop,
}));

// 달력 팝오버를 열어 현재 보이는 달의 day일을 고른다.
function pickDay(label: string, day: number) {
  fireEvent.click(screen.getByLabelText(label));
  const dialog = screen.getByRole('dialog', { name: `${label} 달력` });
  fireEvent.click(
    within(dialog)
      .getAllByRole('button')
      .find((button) => button.textContent === String(day))!,
  );
}
const monthKey = (day: number, time = '') => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(day)}${time}`;
};

async function fillRequired() {
  fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '해커톤' } });
  pickDay('접수 시작 일시', 1);
  fireEvent.click(screen.getByLabelText('접수 시작 일시 시'));
  fireEvent.click(screen.getByRole('option', { name: '09시' }));
  pickDay('접수 종료 일시', 20);
  const editor = screen.getByLabelText('상세정보 본문');
  editor.innerHTML = '<p>내용</p>';
}

// 수정 페이지의 공고 조회 모의가 돌려주는 서버 값 — 초안이 서버 값 위에 합쳐지는지의 기준.
const editChallenge = () => ({
  title: '서버 제목',
  description: '<p>서버 본문</p>',
  price: 0,
  startDate: '2026-11-01T00:00:00.000Z',
  endDate: '2026-11-20T14:59:00.000Z',
  eventStartDate: '2026-11-10',
  eventEndDate: '2026-11-11',
  host: '서버 주최',
  supervisor: null,
  sponsor: null,
  supporter: null,
  targetOther: null,
  attachments: [],
  category: '대회',
  posterUrl: null,
  targets: ['대학생'],
  organizerType: null,
  prizeAmount: null,
  recruitMethod: 'seMOchall',
  recruitUrl: null,
  summary: '서버 요약',
  hashtags: ['태그'],
  topics: [],
  inquiryContact: '',
  visibility: 'public',
});

describe('BizPostingFormPage', () => {
  beforeEach(() => {
    // 이전 테스트가 남긴 폼 초안이 복원되지 않게 지운다.
    localStorage.clear();
    // jsdom에는 innerText가 없어 에디터 본문 검사가 동작하도록 textContent로 대신한다.
    Object.defineProperty(HTMLElement.prototype, 'innerText', {
      configurable: true,
      get() {
        return this.textContent;
      },
      set(value) {
        this.textContent = value;
      },
    });
    // jsdom에는 scrollIntoView가 없어 검증 실패 스크롤 이동이 동작하도록 stub한다.
    Element.prototype.scrollIntoView = vi.fn();
    mocks.create.mockResolvedValue({ data: { id: 'ch-1' } });
    mocks.update.mockResolvedValue({});
    mocks.challenge = editChallenge();
    vi.stubGlobal('fetch', mocks.fetchMock);
    mocks.fetchMock.mockResolvedValue({ ok: true });
    mocks.requestUpload.mockImplementation((args: { purpose?: string }) =>
      Promise.resolve({
        uploadUrl: 'https://upload.example',
        fileId: args?.purpose === 'poster' ? 'poster-1' : 'thumb-1',
      }),
    );
    mocks.finalizeUpload.mockResolvedValue({});
    // 기본은 추천 없음 — 모달이 중앙에서 시작하는 기존 동작이 유지된다.
    mocks.recommendPosterCrop.mockResolvedValue(null);
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('인원 제한 입력이 없고, 접수 기간은 시각까지·행사 기간은 따로 입력한다', async () => {
    const { container } = renderForm();
    expect(screen.queryByLabelText('모집 인원')).toBeNull();
    expect(screen.getByLabelText('접수 시작 일시').textContent).toBe('날짜 선택');
    expect(screen.getByText('접수 기간')).toBeTruthy();
    expect(screen.getByText('행사 기간')).toBeTruthy();
    expect(container.querySelector('img[src*="role-calendar"]')).toBeNull();
  });

  it('대상 칩은 제한없음이 맨 앞이고, 기타를 고르면 직접 입력란이 열린다', () => {
    renderForm();
    const group = screen.getByRole('group', { name: '대상' });
    expect(within(group).getAllByRole('button')[0]?.textContent).toBe('제한없음');
    expect(within(group).queryByText('지역제한')).toBeNull();
    expect(screen.queryByLabelText('대상 기타 내용')).toBeNull();
    fireEvent.click(within(group).getByText('기타'));
    expect(screen.getByLabelText('대상 기타 내용')).toBeTruthy();
  });

  it('주최는 필수이고 비어 있으면 게시하지 않는다', async () => {
    renderForm();
    await fillRequired();
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining('주최')),
    );
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('검증 실패 시 하단 텍스트 대신 토스트로 안내하고 첫 미작성 필드로 화면을 옮긴다', async () => {
    renderForm();
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('제목, 상세정보, 접수 기간을 입력해 주세요.'),
    );
    expect(screen.queryByRole('alert')).toBeNull();
    // DOM 순서 기준 첫 미작성 필드(제목)로 스크롤 이동하고 포커스를 준다.
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
    expect(document.activeElement).toBe(screen.getByLabelText('공고 제목'));
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('검증 실패 후 필드를 고치기 시작하면 남은 필드로 화면·포커스가 다시 이동하지 않는다', async () => {
    renderForm();
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1));
    const title = screen.getByLabelText('공고 제목');
    expect(document.activeElement).toBe(title);

    // invalid가 남아 있어도 제출 실패가 아니면(수정 시작) 스크롤·포커스 이동이 일어나지 않는다.
    fireEvent.change(title, { target: { value: '해' } });
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(title);
  });

  it('상세정보가 첫 미작성 필드면 포커스 불가능한 래퍼 대신 본문 에디터로 포커스한다', async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '해커톤' } });
    pickDay('접수 시작 일시', 1);
    pickDay('접수 종료 일시', 20);
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    // aria-invalid는 EditorBox 래퍼에 붙지만, 포커스는 그 안의 contentEditable 본문으로 간다.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText('상세정보 본문')),
    );
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('주최·주관·행사 기간·대상 기타를 함께 전송한다', async () => {
    renderForm();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    fireEvent.change(screen.getByLabelText('주관'), { target: { value: '주관사' } });
    pickDay('행사 시작일', 10);
    pickDay('행사 종료일', 11);
    fireEvent.click(within(screen.getByRole('group', { name: '대상' })).getByText('기타'));
    fireEvent.change(screen.getByLabelText('대상 기타 내용'), { target: { value: '서울 거주' } });
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));

    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    const { data } = mocks.create.mock.calls[0]![0];
    expect(data).toMatchObject({
      host: '세모챌',
      supervisor: '주관사',
      targetOther: '서울 거주',
      targets: ['기타'],
      attachments: [],
    });
    expect(data).not.toHaveProperty('capacity');
    expect(data.sponsor).toBeUndefined();
    expect(data.startDate).toBe(new Date(monthKey(1, 'T09:00')).toISOString());
    expect(data.endDate).toBe(new Date(monthKey(20, 'T23:59')).toISOString());
    expect(new Date(data.eventStartDate).getDate()).toBe(10);
    expect(new Date(data.eventEndDate).getDate()).toBe(11);
  });

  it('참가비를 입력하면 원 단위로 전송하고, 비우면 무료(0원)로 전송한다', async () => {
    renderForm();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    const price = screen.getByLabelText('참가비(원)');
    fireEvent.change(price, { target: { value: '15000' } });
    fireEvent.click(screen.getByText('자체 결제 링크'));
    fireEvent.change(screen.getByLabelText('참가비 결제 링크'), {
      target: { value: 'https://pay.example' },
    });
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.create.mock.calls[0]![0].data.price).toBe(15000);

    fireEvent.change(price, { target: { value: '' } });
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(2));
    expect(mocks.create.mock.calls[1]![0].data.price).toBe(0);
    // 무료면 납부 정보는 보내지 않는다.
    expect(mocks.create.mock.calls[1]![0].data.feePaymentMethod).toBe('semochall');
    expect(mocks.create.mock.calls[1]![0].data.feePaymentUrl).toBeUndefined();
  });

  it('유료일 때만 납부 방법을 고르고, 계좌 입금 정보를 함께 전송한다', async () => {
    renderForm();
    expect(screen.queryByText('참가비 납부 방법')).toBeNull();
    await fillRequired();
    // 세모챌 결제는 고를 수 없다.
    expect(screen.queryByText('세모챌에서 결제')).toBeNull();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    fireEvent.change(screen.getByLabelText('참가비(원)'), { target: { value: '15000' } });
    fireEvent.click(screen.getByText('계좌 입금'));
    fireEvent.change(screen.getByLabelText('은행명'), { target: { value: '국민은행' } });
    fireEvent.change(screen.getByLabelText('계좌번호'), { target: { value: '123-456' } });
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        '참가비를 받을 은행명·계좌번호·예금주를 입력해 주세요.',
      ),
    );
    expect(mocks.create).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('예금주'), { target: { value: '세모챌' } });
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    expect(mocks.create.mock.calls[0]![0].data).toMatchObject({
      price: 15000,
      feePaymentMethod: 'bank_transfer',
      feeBankName: '국민은행',
      feeAccountNumber: '123-456',
      feeAccountHolder: '세모챌',
    });
    expect(mocks.create.mock.calls[0]![0].data.feePaymentUrl).toBeUndefined();
  });

  it('자체 결제 링크는 올바른 URL만 받아 전송한다', async () => {
    renderForm();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    fireEvent.change(screen.getByLabelText('참가비(원)'), { target: { value: '5000' } });
    fireEvent.click(screen.getByText('자체 결제 링크'));
    fireEvent.change(screen.getByLabelText('참가비 결제 링크'), {
      target: { value: 'https://pay.example/semo' },
    });
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    expect(mocks.create.mock.calls[0]![0].data).toMatchObject({
      feePaymentMethod: 'external_link',
      feePaymentUrl: 'https://pay.example/semo',
    });
  });

  it('참가비가 정수가 아니면 게시하지 않는다', async () => {
    renderForm();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    fireEvent.change(screen.getByLabelText('참가비(원)'), { target: { value: '1000.5' } });
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('참가비는 0 이상의 정수(원)로 입력해 주세요.'),
    );
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('추가된 카테고리와 주제를 선택해 공고 생성 payload에 전송한다', async () => {
    renderForm();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });

    fireEvent.click(screen.getByLabelText('카테고리'));
    const categoryList = screen.getByRole('listbox', { name: '카테고리' });
    expect(
      within(categoryList)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(FIELD_CATEGORIES);
    fireEvent.click(within(categoryList).getByRole('option', { name: '글로벌/어린이' }));

    const topics = screen.getByRole('group', { name: '주제' });
    const addedTopics = [
      '서포터즈/대회활동',
      '공모전 아이디어',
      '행사/전시/이벤트',
      '해외/국제',
      '강연/강의',
    ];
    for (const topic of addedTopics) {
      const chip = within(topics).getByRole('button', { name: topic });
      fireEvent.click(chip);
      expect(chip.getAttribute('aria-pressed')).toBe('true');
    }

    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));

    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ category: '글로벌/어린이', topics: addedTopics }),
      }),
    );
  });

  it('주제 칩을 중첩된 고정 행 없이 하나의 wrapping 컨테이너에 배치한다', () => {
    renderForm();

    const topics = screen.getByRole('group', { name: '주제' });
    const chips = within(topics).getAllByRole('button');
    expect(chips).toHaveLength(27);
    expect([...topics.children]).toEqual(chips);
  });

  it('첨부파일을 private 버킷으로 올리고 목록에서 제거할 수 있다', async () => {
    renderForm();
    const input = screen.getByLabelText('첨부파일 선택');
    const file = new File(['pdf'], '요강.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText(/요강\.pdf/)).toBeTruthy();
    expect(mocks.requestUpload).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: 'private', contentType: 'application/pdf' }),
    );
    fireEvent.click(screen.getByLabelText('요강.pdf 삭제'));
    expect(screen.queryByText(/요강\.pdf/)).toBeNull();
  });

  it('지원하지 않는 첨부 형식은 거절한다', async () => {
    renderForm();
    const file = new File(['x'], 'run.exe', { type: 'application/octet-stream' });
    fireEvent.change(screen.getByLabelText('첨부파일 선택'), { target: { files: [file] } });
    expect((await screen.findByRole('alert')).textContent).toContain('지원하지 않는');
    expect(mocks.requestUpload).not.toHaveBeenCalled();
  });

  it('텍스트 서식 도구는 호버 툴팁 이름과 글자 크기 드롭다운을 가진다', () => {
    renderForm();
    const bold = screen.getByLabelText('굵게');
    expect(bold.parentElement?.getAttribute('data-tip')).toBe('굵게');
    const size = screen.getByLabelText('글자 크기');
    expect(size.closest('[data-tip]')?.getAttribute('data-tip')).toBe('글자 크기');
    fireEvent.click(size);
    expect(screen.getByRole('option', { name: '24px' })).toBeTruthy();
    for (const label of ['글꼴', '글자 색', '가운데 정렬', '위 첨자'])
      expect(screen.getByLabelText(label).closest('[data-tip]')).toBeTruthy();
  });

  it('글자색·배경색은 팔레트에서 골라 에디터에 적용한다', () => {
    const exec = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { configurable: true, value: exec });
    renderForm();
    fireEvent.click(screen.getByLabelText('글자 색'));
    fireEvent.click(screen.getByRole('option', { name: '글자 색 #ef4444' }));
    expect(exec).toHaveBeenCalledWith('styleWithCSS', false, 'true');
    expect(exec).toHaveBeenCalledWith('foreColor', false, '#ef4444');
    expect(screen.queryByRole('listbox', { name: '글자 색 선택' })).toBeNull();

    fireEvent.click(screen.getByLabelText('배경(형광펜) 색'));
    fireEvent.click(screen.getByRole('option', { name: '배경(형광펜) 색 없음' }));
    expect(exec).toHaveBeenCalledWith('hiliteColor', false, 'transparent');
  });

  describe('링크', () => {
    const exec = vi.fn(() => true);
    beforeEach(() => {
      exec.mockClear();
      Object.defineProperty(document, 'execCommand', { configurable: true, value: exec });
    });

    it('prompt 대신 팝오버로 주소를 받고, 선택 글자가 없으면 표시 글자와 함께 삽입한다', () => {
      const prompt = vi.spyOn(window, 'prompt');
      renderForm();
      fireEvent.click(screen.getByLabelText('링크'));
      const dialog = screen.getByRole('dialog', { name: '링크 편집' });
      fireEvent.change(within(dialog).getByLabelText('링크 주소'), {
        target: { value: 'example.com/a' },
      });
      fireEvent.change(within(dialog).getByLabelText('표시할 글자 (선택)'), {
        target: { value: '신청 페이지' },
      });
      fireEvent.click(within(dialog).getByText('적용'));
      expect(prompt).not.toHaveBeenCalled();
      expect(exec).toHaveBeenCalledWith(
        'insertHTML',
        false,
        '<a href="https://example.com/a">신청 페이지</a>',
      );
      expect(screen.queryByRole('dialog', { name: '링크 편집' })).toBeNull();
    });

    it('올바르지 않은 주소는 팝오버 안에서 오류를 보여주고 닫지 않는다', () => {
      renderForm();
      fireEvent.click(screen.getByLabelText('링크'));
      const dialog = screen.getByRole('dialog', { name: '링크 편집' });
      fireEvent.change(within(dialog).getByLabelText('링크 주소'), {
        target: { value: 'javascript:alert(1)' },
      });
      fireEvent.click(within(dialog).getByText('적용'));
      expect(within(dialog).getByRole('alert').textContent).toContain('http(s)://');
      expect(exec).not.toHaveBeenCalledWith('insertHTML', false, expect.anything());
    });

    it('IME 조합 중 Enter는 적용하지 않고, 조합이 끝난 Enter만 적용한다', () => {
      renderForm();
      fireEvent.click(screen.getByLabelText('링크'));
      const dialog = screen.getByRole('dialog', { name: '링크 편집' });
      fireEvent.change(within(dialog).getByLabelText('링크 주소'), {
        target: { value: 'https://example.com' },
      });
      const text = within(dialog).getByLabelText('표시할 글자 (선택)');
      fireEvent.change(text, { target: { value: '신청' } });

      fireEvent.keyDown(text, { key: 'Enter', isComposing: true });
      expect(exec).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog', { name: '링크 편집' })).toBeTruthy();

      fireEvent.keyDown(text, { key: 'Enter' });
      expect(exec).toHaveBeenCalledWith(
        'insertHTML',
        false,
        '<a href="https://example.com">신청</a>',
      );
    });

    it('Esc로 닫는다', () => {
      renderForm();
      fireEvent.click(screen.getByLabelText('링크'));
      fireEvent.keyDown(screen.getByLabelText('링크 주소'), { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: '링크 편집' })).toBeNull();
    });

    it('기존 링크의 주소를 고치면 그 변경도 초안에 저장된다', async () => {
      renderForm();
      const editor = screen.getByLabelText('상세정보 본문');
      editor.innerHTML = '<p><a href="https://old.example">링크 글자</a></p>';
      // 커서를 링크 안에 둔다 — selectionchange가 기억한 위치로 팝오버가 기존 링크를 찾는다.
      const range = document.createRange();
      range.setStart(editor.querySelector('a')!.firstChild!, 1);
      range.collapse(true);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      await act(async () => {
        document.dispatchEvent(new Event('selectionchange'));
      });

      fireEvent.click(screen.getByLabelText('링크'));
      const dialog = screen.getByRole('dialog', { name: '링크 편집' });
      fireEvent.change(within(dialog).getByLabelText('링크 주소'), {
        target: { value: 'https://new.example/path' },
      });
      fireEvent.click(within(dialog).getByText('수정'));

      // setAttribute 직접 변경도 input으로 미러링되어 디바운스 뒤 초안에 남아야 한다.
      expect(editor.querySelector('a')!.getAttribute('href')).toBe('https://new.example/path');
      await waitFor(
        () => expect(localStorage.getItem(DRAFT_KEY)).toContain('https://new.example/path'),
        { timeout: 2000 },
      );
    });
  });

  it('미리보기 버튼은 저장 없이 입력한 내용을 상세 화면 형태로 보여준다', async () => {
    renderForm();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    fireEvent.change(screen.getByLabelText('설명문구'), { target: { value: '한 줄 소개' } });
    fireEvent.click(within(screen.getByRole('group', { name: '대상' })).getByText('기타'));
    fireEvent.change(screen.getByLabelText('대상 기타 내용'), { target: { value: '서울 거주' } });

    fireEvent.click(screen.getByText('미리보기'));

    const dialog = screen.getByRole('dialog', { name: '공고 미리보기' });
    expect(within(dialog).getByText('해커톤')).toBeTruthy();
    expect(within(dialog).getByText(/주최 세모챌/)).toBeTruthy();
    expect(within(dialog).getByText('서울 거주')).toBeTruthy();
    expect(within(dialog).getByText('한 줄 소개')).toBeTruthy();
    expect(within(dialog).getByText(/\.01 09:00 ~ .*\.20 23:59/)).toBeTruthy();
    expect(mocks.create).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '공고 미리보기' })).toBeNull();
  });

  it('해시태그·기타 입력란에는 예시 문구가 없다', () => {
    renderForm();
    expect(screen.getByLabelText('해시태그').getAttribute('placeholder')).toBeNull();
    fireEvent.click(within(screen.getByRole('group', { name: '대상' })).getByText('기타'));
    expect(screen.getByLabelText('대상 기타 내용').getAttribute('placeholder')).toBeNull();
  });

  // 크롭 모달(readImage/makeCroppedFile)이 쓰는 브라우저 API를 흉내 낸다.
  const stubCropApis = () => {
    URL.createObjectURL = vi.fn(() => 'blob:poster');
    URL.revokeObjectURL = vi.fn();
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 1200;
        naturalHeight = 900;
        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
        onload?: () => void;
        onerror?: () => void;
      },
    );
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() })) as never;
    HTMLCanvasElement.prototype.toBlob = vi.fn((callback) =>
      callback(new Blob(['webp'], { type: 'image/webp' })),
    ) as never;
  };
  const selectPoster = (container: HTMLElement, name = 'p.png') => {
    const input = container.querySelector('input[accept="image/*"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], name, { type: 'image/png' })] } });
  };
  const confirmCrop = async () => {
    fireEvent.click(await screen.findByRole('button', { name: '확인' }));
  };

  it('썸네일 크롭 모달을 취소하면 업로드 없이 닫힌다', async () => {
    stubCropApis();
    const { container } = renderForm();
    selectPoster(container);
    expect(await screen.findByRole('dialog')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocks.requestUpload).not.toHaveBeenCalled();
    expect(screen.queryByAltText('포스터 미리보기')).toBeNull();
  });

  it('포스터 업로드가 실패하면 이전 상태를 유지하고 오류를 보여준다', async () => {
    stubCropApis();
    mocks.requestUpload.mockRejectedValue(new Error('boom'));
    const { container } = renderForm();
    selectPoster(container);
    await confirmCrop();

    expect((await screen.findByRole('alert')).textContent).toContain('포스터 업로드에 실패');
    expect(screen.queryByAltText('포스터 미리보기')).toBeNull();
  });

  it('확인 시 원본 포스터와 썸네일을 함께 올리고 저장 payload에 둘 다 담는다', async () => {
    stubCropApis();
    (URL.createObjectURL as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce('blob:source')
      .mockReturnValueOnce('blob:cropped');
    const { container } = renderForm();
    const file = new File(['png-bytes'], 'poster.png', { type: 'image/png' });
    const input = container.querySelector('input[accept="image/*"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    await confirmCrop();

    // 원본은 purpose=poster 그대로, 썸네일은 크롭된 WebP로 각각 업로드된다.
    await waitFor(() =>
      expect(mocks.requestUpload).toHaveBeenCalledWith({
        bucket: 'public',
        purpose: 'poster',
        contentType: 'image/png',
        fileName: 'poster.png',
        sizeBytes: file.size,
      }),
    );
    await waitFor(() =>
      expect(mocks.requestUpload).toHaveBeenCalledWith(
        expect.objectContaining({ bucket: 'public', contentType: 'image/webp' }),
      ),
    );
    expect(mocks.fetchMock).toHaveBeenCalledWith(
      'https://upload.example',
      expect.objectContaining({ body: file }),
    );
    await waitFor(() =>
      expect(screen.getByAltText('포스터 미리보기').getAttribute('src')).toBe('blob:cropped'),
    );

    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    expect(mocks.create.mock.calls[0]![0].data).toMatchObject({
      posterFileId: 'poster-1',
      thumbnailFileId: 'thumb-1',
    });
  });

  it('새 포스터로 다시 업로드하면 이전 크롭 미리보기 URL을 해제한다', async () => {
    stubCropApis();
    (URL.createObjectURL as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce('blob:source-1')
      .mockReturnValueOnce('blob:cropped-1')
      .mockReturnValueOnce('blob:source-2')
      .mockReturnValueOnce('blob:cropped-2');
    const { container } = renderForm();

    selectPoster(container, 'first.png');
    await confirmCrop();
    await waitFor(() =>
      expect(screen.getByAltText('포스터 미리보기').getAttribute('src')).toBe('blob:cropped-1'),
    );

    selectPoster(container, 'second.png');
    await confirmCrop();
    await waitFor(() =>
      expect(screen.getByAltText('포스터 미리보기').getAttribute('src')).toBe('blob:cropped-2'),
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cropped-1');
  });

  it('JPG/PNG/WebP가 아닌 포스터는 거절한다', async () => {
    const { container } = renderForm();
    const input = container.querySelector('input[accept="image/*"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'a.gif', { type: 'image/gif' })] },
    });
    expect((await screen.findByRole('alert')).textContent).toContain('JPG');
    expect(mocks.requestUpload).not.toHaveBeenCalled();
  });

  // 크롭 모달 프리뷰의 좌측 오프셋(%). 원본 1200x900(비율 4/3)에 416:415 프레임이라
  // left = -position.x * (4/3 ÷ 416/415 - 1) * 100% = -position.x * 33.01% 꼴이다.
  const LEFT_FACTOR = (1200 / 900 / (416 / 415) - 1) * 100;
  const modalPreviewLeft = () =>
    parseFloat(screen.getByAltText('포스터 썸네일 자르기 미리보기').style.left);
  const CENTER_LEFT = -0.5 * LEFT_FACTOR;

  it('OCR 추천이 오면 사용자가 건드리기 전의 크롭 위치를 자동으로 잡는다', async () => {
    stubCropApis();
    mocks.recommendPosterCrop.mockResolvedValue({ x: 0.2, y: 0.5 });
    const { container } = renderForm();
    fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '해커톤' } });
    selectPoster(container);
    expect(await screen.findByRole('dialog')).not.toBeNull();

    // 제목을 첫 대상으로 OCR이 호출되고, 결과 위치가 모달 프리뷰에 반영된다.
    await waitFor(() => expect(mocks.recommendPosterCrop).toHaveBeenCalled());
    expect(mocks.recommendPosterCrop.mock.calls[0]![1]).toEqual(['해커톤']);
    expect(mocks.recommendPosterCrop.mock.calls[0]![2]).toBeCloseTo(416 / 415, 6);
    await waitFor(() => expect(modalPreviewLeft()).toBeCloseTo(-0.2 * LEFT_FACTOR, 3));
  });

  it('이전 포스터의 늦은 OCR 결과는 취소 후 다시 고른 현재 모달에 적용되지 않는다', async () => {
    stubCropApis();
    const resolvers: Array<(value: { x: number; y: number }) => void> = [];
    mocks.recommendPosterCrop.mockImplementation(
      () => new Promise((resolve) => resolvers.push(resolve)),
    );
    const { container } = renderForm();
    fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '해커톤' } });

    selectPoster(container, 'a.png');
    expect(await screen.findByRole('dialog')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    selectPoster(container, 'b.png');
    expect(await screen.findByRole('dialog')).not.toBeNull();
    expect(modalPreviewLeft()).toBeCloseTo(CENTER_LEFT, 3);

    // 취소했던 a.png의 OCR이 늦게 끝나도 b.png의 모달은 그대로 중앙에 둔다.
    await act(async () => {
      resolvers[0]!({ x: 0.8, y: 0.5 });
      await Promise.resolve();
    });
    expect(modalPreviewLeft()).toBeCloseTo(CENTER_LEFT, 3);

    // b.png의 OCR이 끝나면 그 위치를 적용한다.
    await act(async () => {
      resolvers[1]!({ x: 0.2, y: 0.5 });
      await Promise.resolve();
    });
    expect(modalPreviewLeft()).toBeCloseTo(-0.2 * LEFT_FACTOR, 3);
  });

  it('캐럿 상태에서 적용한 글자 크기도 제출 시 span으로 바꿔 서버에 별다른 손실 없이 보낸다', async () => {
    // jsdom에는 execCommand가 없어 스텁한다 — 크기 선택의 핵심은 마지막 크기 추적이다.
    Object.defineProperty(document, 'execCommand', { value: vi.fn(), configurable: true });
    renderForm();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    // 캐럿 상태에서 글자 크기 18px 적용.
    fireEvent.click(screen.getByRole('combobox', { name: '글자 크기' }));
    fireEvent.click(screen.getByRole('option', { name: '18px' }));
    // Chrome은 이어지는 입력을 <font size="7">으로 물질화한다 — 같은 HTML을 심어 제출 경로를 검증한다.
    const editor = screen.getByLabelText('상세정보 본문');
    editor.innerHTML = '<div>AAA <font size="7">BBB</font></div>';
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));

    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    const { data } = mocks.create.mock.calls[0]![0];
    expect(data.description).toContain('font-size: 18px');
    expect(data.description).not.toContain('<font');
  });

  it('에디터 캐럿 위치의 굵게 서식을 툴 버튼 눌림 상태로 표시한다', async () => {
    const queryCommandState = vi.fn().mockImplementation((command: string) => command === 'bold');
    Object.defineProperty(document, 'queryCommandState', {
      value: queryCommandState,
      configurable: true,
    });
    renderForm();
    const editor = screen.getByLabelText('상세정보 본문');
    editor.innerHTML = '<div>hello</div>';
    const range = document.createRange();
    range.setStart(editor.firstChild!.firstChild!, 1);
    range.collapse(true);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    await act(async () => {
      document.dispatchEvent(new Event('selectionchange'));
    });
    expect(screen.getByRole('button', { name: '굵게' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: '기울임' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('입력한 제목과 본문을 초안으로 저장해 다시 열어도 복원한다', async () => {
    const first = renderForm();
    fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '초안 제목' } });
    const editor = screen.getByLabelText('상세정보 본문');
    editor.innerHTML = '<p>초안 본문</p>';
    fireEvent.input(editor);
    // 초안 저장 디바운스(500ms)가 지나기를 기다린다.
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toContain('초안 제목'), {
      timeout: 2000,
    });
    first.unmount();

    renderForm();
    await restoreDraft();
    expect(screen.getByLabelText('공고 제목')).toHaveProperty('value', '초안 제목');
    expect(screen.getByLabelText('상세정보 본문').innerHTML).toContain('초안 본문');
  });

  it('임시 저장본이 있으면 불러오기 전까지 폼을 덮지 않고 모달로 묻는다', async () => {
    const first = renderForm();
    fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '초안 제목' } });
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toContain('초안 제목'), {
      timeout: 2000,
    });
    first.unmount();

    renderForm();
    const dialog = await screen.findByRole('dialog', { name: '임시 저장된 공고가 있어요' });
    expect(within(dialog).getByText(/자동 저장된 내용을 불러올까요/)).toBeTruthy();
    expect(screen.getByLabelText('공고 제목')).toHaveProperty('value', '');
    // 선택 전에는 저장기가 돌지 않아 임시 저장본이 지워지거나 덮이지 않는다.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(localStorage.getItem(DRAFT_KEY)).toContain('초안 제목');
  });

  it('불러오지 않기를 고르면 임시 저장본을 지우고 빈 폼으로 시작한다', async () => {
    const first = renderForm();
    fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '초안 제목' } });
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toContain('초안 제목'), {
      timeout: 2000,
    });
    first.unmount();

    renderForm();
    fireEvent.click(await screen.findByRole('button', { name: '불러오지 않기' }));
    expect(screen.queryByRole('dialog', { name: '임시 저장된 공고가 있어요' })).toBeNull();
    expect(screen.getByLabelText('공고 제목')).toHaveProperty('value', '');
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    // 이후 입력은 다시 자동 저장된다.
    fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '새 제목' } });
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toContain('새 제목'), {
      timeout: 2000,
    });
  });

  it('임시 저장본이 없으면 불러오기 모달을 띄우지 않는다', async () => {
    renderForm();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByRole('dialog', { name: '임시 저장된 공고가 있어요' })).toBeNull();
  });

  it('아무것도 고치지 않으면 초안을 남기지 않는다', async () => {
    renderForm();
    // 디바운스가 지나도 baseline과 같아 초안이 저장되지 않아야 한다.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('게시에 성공하면 초안을 지운다', async () => {
    renderForm();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull(), {
      timeout: 2000,
    });
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));

    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toBeNull());
    // 디바운스가 지나도 지워진 초안이 다시 저장되지 않아야 한다(성공 후 저장기는 멈춘다).
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('첨부파일을 초안에서 복원해 그대로 게시할 수 있다', async () => {
    const first = renderForm();
    const file = new File(['pdf'], '요강.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('첨부파일 선택'), { target: { files: [file] } });
    expect(await screen.findByText(/요강\.pdf/)).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toContain('요강.pdf'), {
      timeout: 2000,
    });
    first.unmount();

    renderForm();
    await restoreDraft();
    expect(await screen.findByText(/요강\.pdf/)).toBeTruthy();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모챌' } });
    await waitFor(() => expect(screen.getByText('게시하기')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByText('게시하기'));
    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    expect(mocks.create.mock.calls[0]![0].data.attachments).toEqual([
      { fileId: 'thumb-1', name: '요강.pdf', size: file.size },
    ]);
  });

  it('포스터는 blob URL 대신 파일 id와 서버 URL만 초안에 저장해 복원한다', async () => {
    stubCropApis();
    mocks.finalizeUpload.mockResolvedValue({ url: 'https://cdn.example/thumb.webp' });
    const { container, unmount } = renderForm();
    selectPoster(container);
    await confirmCrop();
    await waitFor(() => expect(screen.getByAltText('포스터 미리보기')).toBeTruthy());
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toContain('poster-1'), {
      timeout: 2000,
    });
    // 새로고침 후 죽는 blob: 미리보기 주소는 초안에 남기지 않는다.
    expect(localStorage.getItem(DRAFT_KEY)).not.toContain('blob:');
    unmount();

    renderForm();
    await restoreDraft();
    expect(screen.getByAltText('포스터 미리보기').getAttribute('src')).toBe(
      'https://cdn.example/thumb.webp',
    );
  });

  it('저장된 초안이 있어도 서버 프리렌더는 순정 폼을 렌더하고 마운트 뒤 복원한다', async () => {
    const first = renderForm();
    fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '초안 제목' } });
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull(), {
      timeout: 2000,
    });
    first.unmount();

    // SSR(renderToString)은 localStorage 없이 렌더하므로 순정 값이어야 hydration이 어긋나지 않는다.
    const html = renderToString(
      <ThemeProvider theme={theme}>
        <BizPostingFormPage />
      </ThemeProvider>,
    );
    expect(html).not.toContain('초안 제목');

    // 클라이언트 마운트 뒤에는 effect가 임시 저장본을 찾아 불러오기를 묻는다.
    renderForm();
    await restoreDraft();
    expect(screen.getByLabelText('공고 제목')).toHaveProperty('value', '초안 제목');
  });

  describe('수정 페이지 초안', () => {
    it('공고 id별 키로 초안을 저장해 새 공고 초안과 섞이지 않는다', async () => {
      renderEditPage();
      fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '수정한 제목' } });
      // 초안 저장 디바운스(500ms)가 지나기를 기다린다.
      await waitFor(() => expect(localStorage.getItem(EDIT_DRAFT_KEY)).toContain('수정한 제목'), {
        timeout: 2000,
      });
      expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    });

    it('다시 열어도 초안이 복원되고 손대지 않은 필드는 서버 값을 유지한다', async () => {
      const first = renderEditPage();
      // 서버 값이 폼에 먼저 채워진다.
      expect(screen.getByLabelText('공고 제목')).toHaveProperty('value', '서버 제목');
      fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '수정한 제목' } });
      await waitFor(() => expect(localStorage.getItem(EDIT_DRAFT_KEY)).not.toBeNull(), {
        timeout: 2000,
      });
      first.unmount();

      renderEditPage();
      await restoreDraft();
      expect(screen.getByLabelText('공고 제목')).toHaveProperty('value', '수정한 제목');
      // 제목만 고쳤으므로 주최는 서버 값 그대로다.
      expect(screen.getByLabelText('주최')).toHaveProperty('value', '서버 주최');
    });

    it('세모챌 신청폼 공고를 외부 링크 모집으로 바꿔 저장할 수 있다', async () => {
      renderEditPage();
      expect(screen.getByLabelText('세모챌에서 만들기')).toHaveProperty('checked', true);
      fireEvent.click(screen.getByLabelText('외부 링크 추가'));
      fireEvent.click(screen.getByText('수정 저장'));
      expect(mocks.toastError).toHaveBeenCalledWith('외부 지원 링크 URL을 입력해 주세요.');
      expect(mocks.update).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText('외부 링크'), {
        target: { value: 'https://example.com/apply' },
      });
      fireEvent.click(screen.getByText('수정 저장'));
      await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
      expect(mocks.update.mock.calls[0]![0].data).toMatchObject({
        recruitMethod: 'external',
        recruitUrl: 'https://example.com/apply',
      });
      // 공고 관리 목록이 저장 전 모집방법을 캐시에서 보여주지 않게 한다.
      await waitFor(() =>
        expect(mocks.invalidateQueries).toHaveBeenCalledWith({
          queryKey: ['infinite', 'my-challenges'],
        }),
      );
    });

    it("'# 게임'처럼 띄워 저장된 주제도 선택된 칩으로 보이고 붙여서 저장한다", async () => {
      mocks.challenge = { ...editChallenge(), topics: ['# 게임'] };
      renderEditPage();
      expect(screen.getByRole('button', { name: '#게임' }).getAttribute('aria-pressed')).toBe(
        'true',
      );
      fireEvent.click(screen.getByText('수정 저장'));
      await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
      expect(mocks.update.mock.calls[0]![0].data.topics).toEqual(['#게임']);
    });

    it('외부 링크 공고를 세모챌 신청폼 모집으로 바꿔 저장할 수 있다', async () => {
      mocks.challenge = {
        ...editChallenge(),
        recruitMethod: 'external',
        recruitUrl: 'https://example.com/apply',
      };
      renderEditPage();
      expect(screen.getByLabelText('외부 링크')).toHaveProperty(
        'value',
        'https://example.com/apply',
      );
      fireEvent.click(screen.getByLabelText('세모챌에서 만들기'));
      expect(screen.queryByLabelText('외부 링크')).toBeNull();
      fireEvent.click(screen.getByText('수정 저장'));
      await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
      const { data } = mocks.update.mock.calls[0]![0];
      expect(data.recruitMethod).toBe('seMOchall');
      expect(data).not.toHaveProperty('recruitUrl');
    });

    it('기존 긴 제목은 유지할 수 있다', async () => {
      const title = '가'.repeat(40);
      mocks.challenge = { ...editChallenge(), title };
      renderEditPage();
      expect(screen.getByLabelText('공고 제목')).toHaveProperty('value', title);
      fireEvent.click(screen.getByText('수정 저장'));
      await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    });

    it('기존 긴 제목을 변경하면 25자는 거절하고 24자는 저장한다', async () => {
      mocks.challenge = { ...editChallenge(), title: '가'.repeat(40) };
      renderEditPage();
      const input = screen.getByLabelText('공고 제목');
      fireEvent.change(input, { target: { value: '나'.repeat(25) } });
      fireEvent.click(screen.getByText('수정 저장'));
      expect(mocks.toastError).toHaveBeenCalledWith('제목은 24자 이하로 입력해 주세요.');
      expect(mocks.update).not.toHaveBeenCalled();
      fireEvent.change(input, { target: { value: '나'.repeat(24) } });
      fireEvent.click(screen.getByText('수정 저장'));
      await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    });

    it('수정 저장에 성공하면 수정 초안을 지운다', async () => {
      renderEditPage();
      fireEvent.change(screen.getByLabelText('공고 제목'), { target: { value: '수정한 제목' } });
      await waitFor(() => expect(localStorage.getItem(EDIT_DRAFT_KEY)).not.toBeNull(), {
        timeout: 2000,
      });
      fireEvent.click(screen.getByText('수정 저장'));

      await waitFor(() => expect(mocks.update).toHaveBeenCalled());
      await waitFor(() => expect(localStorage.getItem(EDIT_DRAFT_KEY)).toBeNull());
      // 디바운스가 지나도 지워진 초안이 다시 저장되지 않아야 한다.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 800));
      });
      expect(localStorage.getItem(EDIT_DRAFT_KEY)).toBeNull();
    });
  });
});

describe('normalizeFontTags', () => {
  const build = (html: string) => {
    const root = document.createElement('div');
    root.innerHTML = html;
    return root;
  };

  it('font[size=7]를 지정한 px의 span으로 바꾼다', () => {
    const root = build('<div>AAA <font size="7">BBB</font></div>');
    normalizeFontTags(root, 18);
    expect(root.innerHTML).toBe('<div>AAA <span style="font-size: 18px;">BBB</span></div>');
  });

  it('px 정보가 없으면 font-size 없이 span으로만 바꾼다', () => {
    const root = build('<font size="7">x</font>');
    normalizeFontTags(root, null);
    expect(root.innerHTML).toBe('<span>x</span>');
  });

  it('color·face 속성을 span style로 옮긴다', () => {
    const root = build('<font color="#ef4444" face="Nanum Myeongjo, serif">x</font>');
    normalizeFontTags(root, null);
    const style = root.querySelector('span')!.getAttribute('style')!;
    expect(style).toContain('color:');
    expect(style).toContain('font-family:');
  });

  it('color·face·size를 한 span에 모두 옮긴다', () => {
    const root = build('<font size="7" color="#ef4444" face="Nanum Myeongjo, serif">x</font>');
    normalizeFontTags(root, 24);
    const style = root.querySelector('span')!.getAttribute('style')!;
    expect(style).toContain('font-size: 24px');
    expect(style).toContain('color:');
    expect(style).toContain('font-family:');
  });

  it('font 안의 캐럿을 변환 뒤 같은 텍스트 오프셋에 되살린다', () => {
    const root = build('<div>a<font size="7">bcde</font>f</div>');
    // jsdom은 document 안의 트리에서만 selection을 유지하므로 붙여서 검증한다.
    document.body.appendChild(root);
    try {
      const fontText = root.querySelector('font')!.firstChild!;
      const range = document.createRange();
      range.setStart(fontText, 2);
      range.collapse(true);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      normalizeFontTags(root, 18);
      expect(root.querySelector('font')).toBeNull();
      const spanText = root.querySelector('span')!.firstChild!;
      expect(selection.anchorNode).toBe(spanText);
      expect(selection.anchorOffset).toBe(2);
    } finally {
      root.remove();
    }
  });

  it('빈 style 속성을 정리한다', () => {
    const root = build('<b style="">x</b><font size="7">y</font>');
    normalizeFontTags(root, 18);
    expect(root.innerHTML).toBe('<b>x</b><span style="font-size: 18px;">y</span>');
  });

  it('font 태그가 없으면 본문을 그대로 둔다', () => {
    const root = build('<p>hello</p>');
    normalizeFontTags(root, 18);
    expect(root.innerHTML).toBe('<p>hello</p>');
  });
});

describe('BizPostingFormPage 피드백 개선 (#1379)', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(HTMLElement.prototype, 'innerText', {
      configurable: true,
      get() {
        return this.textContent;
      },
      set(value) {
        this.textContent = value;
      },
    });
    Element.prototype.scrollIntoView = vi.fn();
    mocks.create.mockResolvedValue({ data: { id: 'ch-1' } });
    mocks.challenge = editChallenge();
    vi.stubGlobal('fetch', mocks.fetchMock);
    mocks.fetchMock.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('포스터 라벨과 포스터/배너 권장 사이즈를 구분해 표시한다', () => {
    renderForm();
    expect(screen.getByText('포스터')).toBeTruthy();
    const hint = screen.getByRole('list', { name: '포스터 파일 규격' });
    expect(hint.textContent).toContain('JPG · PNG · WebP');
    expect(hint.textContent).toContain('20MB 이하');
    expect(hint.textContent).toContain('416×415px');
    expect(hint.textContent).toContain('PC 822×193px');
    expect(hint.textContent).toContain('모바일 350×100px');
  });

  it('첨부파일과 본문 이미지 규격을 안내한다', () => {
    renderForm();
    const attach = screen.getByRole('list', { name: '첨부파일 규격' });
    expect(attach.textContent).toContain('HWPX');
    expect(attach.textContent).toContain('파일당 10MB 이하, 최대 10개');
    const body = screen.getByRole('list', { name: '본문 이미지 규격' });
    expect(body.textContent).toContain('1920px');
  });

  it('제목 글자 수 카운터를 보여주고 24자로 제한한다', () => {
    renderForm();
    const title = screen.getByLabelText('공고 제목');
    expect(title.getAttribute('maxlength')).toBe('24');
    expect(screen.getByText('0/24')).toBeTruthy();
    fireEvent.change(title, { target: { value: '해커톤 공모전' } });
    expect(document.getElementById('posting-title-count')?.textContent).toBe('7/24');
  });

  it('상세정보 에디터가 공개 설정을 포함한 다른 필드들보다 마지막에 위치한다', () => {
    renderForm();
    const editorLabel = screen.getByText('상세정보를 적어주세요.');
    const visibilityLabel = screen.getByRole('radio', { name: '공개' });
    const contactLabel = screen.getByText('문의연락처');
    expect(
      visibilityLabel.compareDocumentPosition(editorLabel) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      contactLabel.compareDocumentPosition(editorLabel) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('15MB 포스터는 크롭 모달을 열고 21MB 포스터와 11MB 첨부파일은 거절한다', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:poster');
    URL.revokeObjectURL = vi.fn();
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 1200;
        naturalHeight = 900;
        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
        onload?: () => void;
        onerror?: () => void;
      },
    );
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() })) as never;
    HTMLCanvasElement.prototype.toBlob = vi.fn((callback) =>
      callback(new Blob(['webp'], { type: 'image/webp' })),
    ) as never;

    const { container } = renderForm();
    const posterInput = container.querySelector('input[accept="image/*"]') as HTMLInputElement;
    const bigFile = (mb: number, name: string, type: string) => {
      const file = new File(['x'], name, { type });
      Object.defineProperty(file, 'size', { value: mb * 1024 * 1024 });
      return file;
    };

    fireEvent.change(posterInput, {
      target: { files: [bigFile(15, '15mb.png', 'image/png')] },
    });
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));

    fireEvent.change(posterInput, {
      target: { files: [bigFile(21, '21mb.png', 'image/png')] },
    });
    expect((await screen.findByRole('alert')).textContent).toContain(
      '포스터는 20MB 이하만 올릴 수 있습니다.',
    );

    fireEvent.change(screen.getByLabelText('첨부파일 선택'), {
      target: { files: [bigFile(11, '11mb.pdf', 'application/pdf')] },
    });
    expect((await screen.findByRole('alert')).textContent).toContain(
      '파일은 10MB 이하만 올릴 수 있습니다.',
    );
  });

  it('homepageUrl이 없는 구버전 초안도 거부하지 않고 빈 홈페이지 링크로 복원한다', async () => {
    const legacyDraft = {
      title: '구버전 초안',
      description: '<p>본문</p>',
      startDate: '2026-12-01T00:00',
      endDate: '2026-12-20T23:59',
      eventStartDate: '',
      eventEndDate: '',
      host: '세모주최',
      supervisor: '',
      sponsor: '',
      supporter: '',
      targetOther: '',
      attachments: [],
      category: '대회',
      targets: ['대학생'],
      organizerType: null,
      prizeAmount: '',
      poster: null,
      recruit: 'semo',
      recruitUrl: '',
      summary: '',
      hashtags: '',
      topics: [],
      inquiryContact: '',
      visibility: 'public',
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ value: legacyDraft, savedAt: Date.now() }));
    renderForm();
    await restoreDraft();
    expect((screen.getByLabelText('공고 제목') as HTMLInputElement).value).toBe('구버전 초안');
    expect((screen.getByLabelText('홈페이지 링크') as HTMLInputElement).value).toBe('');
  });

  it('홈페이지 링크는 http(s)만 저장하고 비정상 URL은 거부한다', async () => {
    renderForm();
    await fillRequired();
    fireEvent.change(screen.getByLabelText('주최'), { target: { value: '세모주최' } });
    const homepage = screen.getByLabelText('홈페이지 링크');

    fireEvent.change(homepage, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: '게시하기' }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        '홈페이지 링크는 http(s)://로 시작하는 올바른 URL이어야 합니다.',
      ),
    );
    expect(mocks.create).not.toHaveBeenCalled();

    fireEvent.change(homepage, { target: { value: 'https://example.com/contest' } });
    fireEvent.click(screen.getByRole('button', { name: '게시하기' }));
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ homepageUrl: 'https://example.com/contest' }),
        }),
      ),
    );
  });
});
