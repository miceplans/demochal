import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { clearAllFormDrafts } from '@/lib/form-draft';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import {
  AdminEmailComposeScreen,
  AdminEmailThreadScreen,
  AdminEmailsScreen,
} from './AdminEmailsScreen';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  automated: vi.fn(),
  promotions: vi.fn(),
  detail: vi.fn(),
  send: vi.fn(),
  create: vi.fn(),
  updateStatus: vi.fn(),
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));

vi.mock('@semochal/api-client', () => ({
  getApiErrorMessage: (error: unknown) =>
    (error as { body?: { message?: string } } | null)?.body?.message,
  generated: {
    useListAdminEmails: mocks.list,
    useListAdminAutomatedEmails: mocks.automated,
    useListAdminPromotionEmails: mocks.promotions,
    useGetAdminEmail: mocks.detail,
    useSendAdminEmailReply: mocks.send,
    useCreateAdminEmail: mocks.create,
    useUpdateAdminEmailStatus: mocks.updateStatus,
    getGetAdminEmailQueryKey: (id: string) => [`/admin/emails/${id}`],
    getListAdminEmailsQueryKey: () => ['/admin/emails'],
  },
}));

vi.mock('./parts', () => ({
  AdminTable: ({
    rows,
    onRowClick,
  }: {
    rows: Array<{
      id: string;
      subject?: string;
      customerEmail?: string;
      lastMessage?: string;
      recipient?: string;
    }>;
    columns?: unknown;
    selectedRowId?: string;
    onRowClick?: (row: {
      id: string;
      subject?: string;
      customerEmail?: string;
      lastMessage?: string;
    }) => void;
  }) => (
    <div role="table">
      {rows.map((row) => (
        <button key={row.id} type="button" onClick={() => onRowClick?.(row)}>
          <span>{row.subject}</span>
          <span>{row.customerEmail}</span>
          <span>{row.lastMessage}</span>
          <span>{row.recipient}</span>
        </button>
      ))}
    </div>
  ),
  AdminInlineNotice: ({ children, ...props }: { children: ReactNode }) => (
    <div {...props}>{children}</div>
  ),
  AdminPageTitle: ({ children }: { children: ReactNode }) => <h1>{children}</h1>,
  ApproveButton: ({ children, ...props }: { children: ReactNode }) => (
    <button {...props}>{children}</button>
  ),
  RejectButton: ({ children, ...props }: { children: ReactNode }) => (
    <button {...props}>{children}</button>
  ),
  FieldLabel: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  SelectFilter: ({
    label,
    value,
    disabled,
    onChange,
  }: {
    label: string;
    value?: string;
    disabled?: boolean;
    onChange?: (value: string) => void;
  }) => (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange?.(event.target.value)}
    >
      <option value="">{label}</option>
      <option value="미처리">미처리</option>
      <option value="처리중">처리중</option>
      <option value="완료">완료</option>
    </select>
  ),
  StatCard: ({ label, value }: { label: string; value: string }) => (
    <div>
      {label}
      {value}
    </div>
  ),
  StatRow: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Badge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  FilterBar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SearchFilter: ({
    value,
    onChange,
    label,
  }: {
    value?: string;
    onChange?: (value: string) => void;
    label: string;
  }) => (
    <input aria-label={label} value={value} onChange={(event) => onChange?.(event.target.value)} />
  ),
}));

type StatusVariables = { id: string; data: { status: 'open' | 'pending' | 'resolved' } };
type StatusContext = {
  previousDetail: unknown;
  previousLists: Array<[readonly unknown[], unknown]>;
};
type StatusMutationOptions = {
  mutation?: {
    onMutate?: (variables: StatusVariables) => Promise<StatusContext>;
    onError?: (error: Error, variables: StatusVariables, context: StatusContext) => void;
    onSuccess?: (
      response: { status: 200; data: { id: string; status: 'open' | 'pending' | 'resolved' } },
      variables: StatusVariables,
    ) => void;
  };
};

describe('AdminEmailsScreen', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    mocks.list.mockReturnValue({
      data: {
        status: 200,
        data: [
          {
            id: 'thread-1',
            subject: '문의',
            customerEmail: 'customer@example.com',
            status: 'open',
            lastMessage: '도와주세요',
            lastMessageAt: '2026-10-02T00:00:00.000Z',
          },
        ],
      },
      isPending: false,
      isError: false,
    });
    mocks.automated.mockReturnValue({
      data: {
        status: 200,
        data: [
          {
            id: 'auto-1',
            subject: '[세모챌] 인증 결과 안내',
            type: 'verification.result',
            recipient: 'k***@gmail.com',
            textBody:
              '사업자 인증이 승인되었습니다.\n\n확인하기: https://semochall.com/notifications',
            status: 'sent',
            sentAt: '2026-10-02T00:00:00.000Z',
          },
        ],
      },
      isPending: false,
      isError: false,
      isSuccess: true,
    });
    mocks.promotions.mockReturnValue({ data: undefined, isPending: false, isError: false });
    mocks.detail.mockReturnValue({
      data: {
        status: 200,
        data: {
          id: 'thread-1',
          subject: '문의',
          customerEmail: 'customer@example.com',
          status: 'open',
          messages: [
            {
              id: 'message-1',
              direction: 'inbound',
              fromAddress: 'customer@example.com',
              messageId: 'root@example.com',
              textBody: '도와주세요',
              sentAt: '2026-10-02T00:00:00.000Z',
              references: [],
              attachments: [],
            },
          ],
        },
      },
      isPending: false,
    });
    mocks.send.mockReturnValue({ isPending: false, isError: false, mutateAsync: mocks.send });
    mocks.create.mockReturnValue({ isPending: false, isError: false, mutateAsync: mocks.create });
    mocks.updateStatus.mockReturnValue({ isPending: false, mutate: mocks.updateStatus });
  });

  it('renders a thread table and opens the mail view page when selected', async () => {
    const user = userEvent.setup();
    render(<AdminEmailsScreen />);
    await user.click(screen.getByRole('button', { name: /문의/ }));
    expect(mocks.push).toHaveBeenCalledWith('/admin/emails/thread-1');
  });

  it('filters the list with the status chips and shows counts', async () => {
    const user = userEvent.setup();
    render(<AdminEmailsScreen />);
    const chip = screen.getByRole('button', { name: /^미처리/ });
    expect(chip.textContent).toContain('1');
    await user.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(mocks.list).toHaveBeenCalledWith({ q: undefined, status: 'open', mailbox: 'support' });
  });

  it('switches between help@ and no-reply@ mailboxes', async () => {
    const user = userEvent.setup();
    render(<AdminEmailsScreen />);
    expect(
      screen.getByRole('tab', { name: /help@semochall\.com/ }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByRole('button', { name: '+ 새 메일' })).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: /no-reply@semochall\.com/ }));
    expect(screen.getByText('k***@gmail.com')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ 새 메일' })).toBeNull();
    expect(screen.queryByText('도와주세요')).toBeNull();
  });

  it('shows and hides the selected automated email text body', async () => {
    const user = userEvent.setup();
    render(<AdminEmailsScreen />);
    await user.click(screen.getByRole('tab', { name: /no-reply@semochall\.com/ }));
    const item = screen.getByRole('button', { name: /인증 결과 안내/ });
    expect(item.getAttribute('aria-expanded')).toBe('false');
    await user.click(item);
    expect(screen.getByText(/사업자 인증이 승인되었습니다/)).toBeTruthy();
    expect(item.getAttribute('aria-expanded')).toBe('true');
    await user.click(item);
    expect(screen.queryByText(/사업자 인증이 승인되었습니다/)).toBeNull();
  });

  it('shows the selected automated email as the html that was sent', async () => {
    // jsdom에는 ResizeObserver가 없다.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    const response = mocks.automated().data;
    mocks.automated.mockReturnValue({
      data: {
        ...response,
        data: [{ ...response.data[0], htmlBody: '<table><tr><td>디자인 본문</td></tr></table>' }],
      },
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    render(<AdminEmailsScreen />);
    await user.click(screen.getByRole('tab', { name: /no-reply@semochall\.com/ }));
    const item = screen.getByRole('button', { name: /인증 결과 안내/ });
    await user.click(item);
    const frame = screen.getByTitle('메일 본문');
    expect(frame.getAttribute('srcdoc')).toContain('디자인 본문');
    expect(frame.closest(`#${item.getAttribute('aria-controls')}`)).toBeTruthy();
    expect(screen.queryByText(/사업자 인증이 승인되었습니다/)).toBeNull();
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists only promotion threads in the 홍보 tab', async () => {
    const user = userEvent.setup();
    render(<AdminEmailsScreen />);
    expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ mailbox: 'support' }));
    mocks.list.mockClear();
    await user.click(screen.getByRole('tab', { name: /news@semochall\.com/ }));
    expect(mocks.list).toHaveBeenCalled();
    for (const [params] of mocks.list.mock.calls) expect(params.mailbox).toBe('promotion');
    expect(screen.queryByRole('button', { name: '+ 새 메일' })).toBeNull();
  });

  it('restores the mailbox, filter and search after leaving the screen, until logout', async () => {
    const user = userEvent.setup();
    const first = render(<AdminEmailsScreen />);
    await user.click(screen.getByRole('tab', { name: /news@semochall\.com/ }));
    await user.click(screen.getByRole('button', { name: /^처리중/ }));
    await user.type(screen.getByRole('textbox'), 'host');
    first.unmount();

    const second = render(<AdminEmailsScreen />);
    expect(
      screen.getByRole('tab', { name: /news@semochall\.com/ }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByRole('button', { name: /^처리중/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('textbox')).toHaveProperty('value', 'host');
    await user.click(screen.getByRole('button', { name: '보낸 메일' }));
    second.unmount();

    const third = render(<AdminEmailsScreen />);
    expect(screen.getByRole('button', { name: '보낸 메일' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    third.unmount();

    clearAllFormDrafts();
    render(<AdminEmailsScreen />);
    expect(
      screen.getByRole('tab', { name: /help@semochall\.com/ }).getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('returns to the mailbox the opened mail belongs to', async () => {
    const detail = mocks.detail().data;
    mocks.detail.mockReturnValue({
      data: { ...detail, data: { ...detail.data, mailbox: 'promotion' } },
      isPending: false,
    });
    const user = userEvent.setup();
    const thread = render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminEmailThreadScreen id="thread-1" />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole('button', { name: '메일함으로 돌아가기' }));
    expect(mocks.push).toHaveBeenCalledWith('/admin/emails');
    thread.unmount();
    render(<AdminEmailsScreen />);
    expect(
      screen.getByRole('tab', { name: /news@semochall\.com/ }).getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('shows sent promotion emails and opens the mail', async () => {
    mocks.promotions.mockReturnValue({
      data: {
        status: 200,
        data: [
          {
            id: 'p1',
            threadId: 'thread-9',
            recipient: 'host@example.com',
            theme: 'it',
            subject: '(광고) 안내',
            deliveryStatus: 'FAILED',
            sentAt: '2026-12-21T05:00:00Z',
            replied: true,
          },
        ],
      },
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    render(<AdminEmailsScreen />);
    await user.click(screen.getByRole('tab', { name: /news@semochall\.com/ }));
    expect(screen.queryByText('host@example.com')).toBeNull();
    await user.click(screen.getByRole('button', { name: '보낸 메일' }));
    expect(screen.getByText('IT/과학')).toBeTruthy();
    expect(screen.getByText('발송 실패')).toBeTruthy();
    expect(screen.getByText('회신 옴')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /host@example\.com/ }));
    expect(mocks.push).toHaveBeenCalledWith('/admin/emails/thread-9');
  });

  it('renders the html body in an isolated frame without scripts', async () => {
    // jsdom에는 ResizeObserver가 없다. iframe load 뒤 본문을 관찰하는 것까지 확인한다.
    const observe = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = observe;
        disconnect = vi.fn();
      },
    );
    const detail = mocks.detail().data;
    mocks.detail.mockReturnValue({
      data: {
        ...detail,
        data: {
          ...detail.data,
          messages: [
            {
              id: 'html-1',
              direction: 'inbound',
              fromAddress: 'customer@example.com',
              textBody: '> 깨진 인용문',
              htmlBody:
                '<table style="width:600px"><tr><td>회신 본문</td></tr></table><script>alert(1)</script><img src="x" onerror="alert(1)">',
            },
          ],
        },
      },
      isPending: false,
      isError: false,
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminEmailThreadScreen id="thread-1" />
      </QueryClientProvider>,
    );
    const frame = screen.getByTitle('메일 본문');
    expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts');
    const srcDoc = frame.getAttribute('srcdoc') ?? '';
    expect(srcDoc).toContain('회신 본문');
    expect(srcDoc).toContain('width:600px');
    expect(srcDoc).not.toMatch(/<script|onerror/);
    expect(screen.queryByText('> 깨진 인용문')).toBeNull();
    await waitFor(() => expect(observe).toHaveBeenCalled());
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the recipient and a Re: subject in the reply form', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <AdminEmailThreadScreen id="thread-1" />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText('받는 사람')).toHaveProperty('value', 'customer@example.com');
    expect(screen.getByLabelText('답장 제목')).toHaveProperty('value', 'Re: 문의');
  });

  it('keeps the reply draft on the mail view page when sending fails', async () => {
    mocks.send.mockReturnValue({
      isPending: false,
      isError: true,
      mutateAsync: vi.fn().mockRejectedValue(new Error('SES failed')),
    });
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <AdminEmailThreadScreen id="thread-1" />
      </QueryClientProvider>,
    );
    const textarea = screen.getByPlaceholderText('답장 내용을 입력하세요.');
    await user.type(textarea, '재시도할 답장');
    await user.click(screen.getByRole('button', { name: '답장 보내기' }));
    expect(textarea).toHaveProperty('value', '재시도할 답장');
    await user.selectOptions(screen.getByRole('combobox', { name: '상태' }), '처리중');
    expect(mocks.updateStatus).toHaveBeenCalledWith({
      id: 'thread-1',
      data: { status: 'pending' },
    });
  });

  it('shows the server reason when the reply is rejected', () => {
    mocks.send.mockReturnValue({
      isPending: false,
      isError: true,
      error: { body: { message: '답장할 메시지의 수신 주소를 찾을 수 없습니다.' } },
      mutateAsync: vi.fn(),
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <AdminEmailThreadScreen id="thread-1" />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('alert').textContent).toBe(
      '답장할 메시지의 수신 주소를 찾을 수 없습니다.',
    );
  });

  it('updates observed detail, list, and summary immediately, then restores both when status saving fails', async () => {
    let statusOptions: StatusMutationOptions | undefined;
    mocks.updateStatus.mockImplementation((options: StatusMutationOptions) => {
      statusOptions = options;
      return { isPending: false, isError: false, mutate: vi.fn() };
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const cachedList = {
      status: 200,
      data: [
        { id: 'thread-1', status: 'open' },
        { id: 'thread-2', status: 'resolved' },
      ],
    };
    const cachedDetail = { status: 200, data: { id: 'thread-1', status: 'open' } };
    queryClient.setQueryData(['/admin/emails/thread-1'], cachedDetail);
    queryClient.setQueryData(['/admin/emails'], cachedList);
    function EmailStatusCacheObserver() {
      const detail = useQuery({
        queryKey: ['/admin/emails/thread-1'],
        queryFn: async () => cachedDetail,
        enabled: false,
      });
      const list = useQuery({
        queryKey: ['/admin/emails'],
        queryFn: async () => cachedList,
        enabled: false,
      });
      const rows = list.data?.status === 200 ? list.data.data : [];
      return (
        <>
          <output data-testid="detail-status">{detail.data?.data.status}</output>
          <output data-testid="row-status">{rows[0]?.status}</output>
          <output data-testid="open-count">
            {rows.filter((row) => row.status === 'open').length}
          </output>
          <output data-testid="pending-count">
            {rows.filter((row) => row.status === 'pending').length}
          </output>
        </>
      );
    }
    render(
      <QueryClientProvider client={queryClient}>
        <AdminEmailThreadScreen id="thread-1" />
        <EmailStatusCacheObserver />
      </QueryClientProvider>,
    );

    let context: StatusContext | undefined;
    await act(async () => {
      context = await statusOptions?.mutation?.onMutate?.({
        id: 'thread-1',
        data: { status: 'pending' },
      });
    });

    expect(queryClient.getQueryData(['/admin/emails/thread-1'])).toEqual({
      status: 200,
      data: { id: 'thread-1', status: 'pending' },
    });
    expect(queryClient.getQueryData(['/admin/emails'])).toEqual({
      status: 200,
      data: [
        { id: 'thread-1', status: 'pending' },
        { id: 'thread-2', status: 'resolved' },
      ],
    });
    await waitFor(() => {
      expect(screen.getByTestId('detail-status').textContent).toBe('pending');
      expect(screen.getByTestId('row-status').textContent).toBe('pending');
      expect(screen.getByTestId('open-count').textContent).toBe('0');
      expect(screen.getByTestId('pending-count').textContent).toBe('1');
    });

    act(() => {
      statusOptions?.mutation?.onSuccess?.(
        { status: 200, data: { id: 'thread-1', status: 'resolved' } },
        { id: 'thread-1', data: { status: 'pending' } },
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId('detail-status').textContent).toBe('resolved');
      expect(screen.getByTestId('row-status').textContent).toBe('resolved');
      expect(screen.getByTestId('pending-count').textContent).toBe('0');
    });

    act(() => {
      statusOptions?.mutation?.onError?.(
        new Error('save failed'),
        { id: 'thread-1', data: { status: 'pending' } },
        context!,
      );
    });
    expect(queryClient.getQueryData(['/admin/emails/thread-1'])).toEqual(cachedDetail);
    expect(queryClient.getQueryData(['/admin/emails'])).toEqual(cachedList);
  });

  it('blocks another status selection while saving and shows an error after a failed update', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mocks.updateStatus.mockReturnValue({ isPending: true, isError: true, mutate: vi.fn() });
    render(
      <QueryClientProvider client={queryClient}>
        <AdminEmailThreadScreen id="thread-1" />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('combobox', { name: '상태' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('alert').textContent).toContain('상태를 변경하지 못했어요');
  });

  it('renders a separate compose page and sends a new email', async () => {
    const user = userEvent.setup();
    mocks.create.mockReturnValue({
      isPending: false,
      isError: false,
      mutateAsync: vi.fn().mockResolvedValue({ status: 201 }),
    });
    render(<AdminEmailComposeScreen />);
    expect(screen.getByRole('heading', { name: '새 메일 작성' })).toBeTruthy();
    await user.type(screen.getByPlaceholderText('customer@example.com'), 'customer@example.com');
    await user.type(screen.getByPlaceholderText('문의 답변을 입력하세요'), '새 문의 답변');
    await user.type(screen.getByPlaceholderText('메일 내용을 입력하세요.'), '안녕하세요.');
    await user.click(screen.getByRole('button', { name: '메일 보내기' }));
    expect(mocks.create.mock.results[0]?.value.mutateAsync).toHaveBeenCalledWith({
      data: {
        to: 'customer@example.com',
        subject: '새 문의 답변',
        text: '안녕하세요.',
      },
    });
  });
});
