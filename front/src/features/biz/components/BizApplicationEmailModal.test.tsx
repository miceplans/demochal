import { ThemeProvider } from '@emotion/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Application } from '@semochal/api-client';
import { theme } from '@/styles/theme';
import { BizApplicationEmailModal } from './BizApplicationEmailModal';

const mocks = vi.hoisted(() => ({ send: vi.fn(), success: vi.fn() }));
vi.mock('@semochal/api-client', () => ({
  generated: {
    useSendApplicationEmails: () => ({ mutateAsync: mocks.send, isPending: false }),
  },
}));
vi.mock('@/components/common/Toast', () => ({ useToast: () => ({ success: mocks.success }) }));
vi.mock('@/components/biz/BizShell', async () => {
  const { default: styled } = await import('@emotion/styled');
  return { OutlineButton: styled.button({}), PrimaryButton: styled.button({}) };
});

const row = (id: string, applicantName: string, extra: Partial<Application> = {}): Application => ({
  id,
  challengeId: 'c-1',
  userId: `user-${id}`,
  applicantName,
  status: 'reviewing',
  createdAt: '2026-10-01T00:00:00Z',
  teammates: [],
  evaluation: 'pass',
  ...extra,
});
const rows = [
  row('a', '합격자'),
  row('b', '이미받은사람', {
    lastEmail: { status: 'sent', result: 'pass', createdAt: '2026-10-02T00:00:00Z' },
  }),
  row('c', '불합격자', { evaluation: 'fail' }),
  row('d', '미정자', { evaluation: 'undecided' }),
];
const onSent = vi.fn();
const open = () =>
  render(
    <ThemeProvider theme={theme}>
      <BizApplicationEmailModal
        challengeId="c-1"
        challengeTitle="해커톤"
        rows={rows}
        onClose={vi.fn()}
        onSent={onSent}
      />
    </ThemeProvider>,
  );
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  mocks.send.mockReset().mockResolvedValue({ status: 202, data: { queued: 1 } });
  onSent.mockReset();
});
afterEach(cleanup);

it('아직 메일을 받지 않은 합격자만 기본 선택하고, 미리보기를 거쳐 보낸다', async () => {
  open();
  await click('미리보기');
  expect(screen.getByText('[해커톤] 합격을 축하드립니다')).toBeTruthy();
  expect(mocks.send).not.toHaveBeenCalled();
  await click('1명에게 보내기');
  expect(mocks.send).toHaveBeenCalledWith({
    data: expect.objectContaining({
      challengeId: 'c-1',
      applicationIds: ['a'],
      subject: '[{행사명}] 합격을 축하드립니다',
      publishResult: true,
      requestId: expect.any(String),
    }),
  });
  expect(onSent).toHaveBeenCalled();
});

it('실패 후 다시 보내도 같은 requestId를 쓴다', async () => {
  mocks.send.mockRejectedValueOnce(new Error('network'));
  open();
  await click('미리보기');
  await click('1명에게 보내기');
  expect(onSent).not.toHaveBeenCalled();
  await click('1명에게 보내기');
  const [first, second] = mocks.send.mock.calls;
  expect(second?.[0].data.requestId).toBe(first?.[0].data.requestId);
});

it('대상을 바꾸면 기본 문구가 바뀌지만 직접 고친 문구는 유지한다', async () => {
  open();
  await click('불합격 1');
  const subject = screen.getByLabelText('제목') as HTMLInputElement;
  expect(subject.value).toBe('[{행사명}] 지원 결과 안내');
  fireEvent.change(subject, { target: { value: '직접 쓴 제목' } });
  await click('합격 2');
  expect(subject.value).toBe('직접 쓴 제목');
});

it('미정 지원자가 포함되면 {결과}를 쓴 메일을 막는다', async () => {
  open();
  await click('전체 4');
  expect(screen.getByRole('alert').textContent).toContain('{결과}');
  expect((screen.getByRole('button', { name: '미리보기' }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  await userEvent.click(screen.getByRole('checkbox', { name: /미정자/ }));
  expect(screen.queryByRole('alert')).toBeNull();
});
