import { describe, expect, it, vi } from 'vitest';
import { ApplicationEmailProcessorService } from './application-email.processor.js';
import { parseApplicationEmailJob, renderApplicationEmail } from './application-email.js';
import { EmailSendInFlightError } from './notification-email.processor.js';

const input = {
  subject: '[{행사명}] 결과 안내',
  body: '{이름}님,\n\n{결과}입니다. <b>축하</b>',
  result: 'pass' as const,
  applicantName: '홍길동',
  challengeTitle: 'AI 챌린지',
  businessName: '세모재단',
  inquiryContact: 'help@example.com',
  frontendOrigin: 'https://example.com/',
};

describe('renderApplicationEmail', () => {
  it('자리표시자를 채우고 HTML은 escape한다', () => {
    const mail = renderApplicationEmail(input);
    expect(mail.subject).toBe('[AI 챌린지] 결과 안내');
    expect(mail.text).toContain('홍길동님,');
    expect(mail.text).toContain('합격입니다.');
    expect(mail.html).toContain('&lt;b&gt;축하&lt;/b&gt;');
    expect(mail.html).not.toContain('<b>');
    expect(mail.html).toContain('문의: help@example.com');
    expect(mail.html).toContain('세모재단의 요청으로');
    expect(mail.html).toContain('href="https://example.com/my/applications"');
  });

  it('이름에 든 자리표시자는 다시 치환하지 않고, 이름이 없으면 지원자로 부른다', () => {
    expect(renderApplicationEmail({ ...input, applicantName: '{결과}' }).text).toContain(
      '{결과}님,',
    );
    expect(renderApplicationEmail({ ...input, applicantName: null }).text).toContain('지원자님,');
  });
});

it('다른 이메일 작업과 형식을 구분한다', () => {
  const job = { eventId: 'e', payload: { applicationEmailId: 'mail-1' } };
  expect(parseApplicationEmailJob(job)).toEqual(job);
  expect(parseApplicationEmailJob({ eventId: 'e', payload: { messageId: 'm' } })).toBeNull();
});

describe('ApplicationEmailProcessorService', () => {
  const job = { eventId: 'e', payload: { applicationEmailId: 'mail-1' } };
  const row = {
    email: { status: 'queued', subject: '제목', body: '본문', result: 'pass' },
    applicantName: '홍길동',
    recipient: 'user@example.com' as string | null,
    withdrawnAt: null,
    challengeTitle: 'AI 챌린지',
    businessName: '세모재단',
    inquiryContact: null,
  };
  const setup = (found: unknown[], claimed: unknown[] = [{ id: 'mail-1' }]) => {
    const chain: any = { where: () => ({ limit: vi.fn().mockResolvedValue(found) }) };
    chain.innerJoin = () => chain;
    const set = vi.fn((_values: unknown) => ({
      where: () =>
        Object.assign(Promise.resolve(undefined), {
          returning: vi.fn().mockResolvedValue(claimed),
        }),
    }));
    const db: any = { select: () => ({ from: () => chain }), update: () => ({ set }) };
    const ses = { send: vi.fn().mockResolvedValue({}) };
    const statuses = () => set.mock.calls.map(([values]) => (values as { status: string }).status);
    return { processor: new ApplicationEmailProcessorService(db, ses as never), ses, statuses };
  };

  it('선점한 뒤 보내고 sent로 기록한다', async () => {
    const { processor, ses, statuses } = setup([row]);
    await expect(processor.process(job)).resolves.toBe('sent');
    expect(ses.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'user@example.com', subject: '제목' }),
    );
    expect(statuses()).toEqual(['sending', 'sent']);
  });

  it('이미 보낸 메일과 다른 워커가 보내는 메일은 다시 보내지 않는다', async () => {
    const sent = setup([{ ...row, email: { ...row.email, status: 'sent' } }]);
    await expect(sent.processor.process(job)).resolves.toBe('already_sent');
    expect(sent.ses.send).not.toHaveBeenCalled();
    const busy = setup([row], []);
    await expect(busy.processor.process(job)).rejects.toThrow(EmailSendInFlightError);
    expect(busy.ses.send).not.toHaveBeenCalled();
  });

  it('SES 실패는 failed로 남기고 재시도하게 던진다', async () => {
    const { processor, ses, statuses } = setup([row]);
    ses.send.mockRejectedValue(new Error('boom'));
    await expect(processor.process(job)).rejects.toThrow('boom');
    expect(statuses()).toEqual(['sending', 'failed']);
  });

  it('탈퇴한 지원자는 보내지 않고 실패로 확정한다', async () => {
    const { processor, ses, statuses } = setup([{ ...row, recipient: null }]);
    await expect(processor.process(job)).resolves.toBe('recipient_missing');
    expect(ses.send).not.toHaveBeenCalled();
    expect(statuses()).toEqual(['failed']);
  });
});
