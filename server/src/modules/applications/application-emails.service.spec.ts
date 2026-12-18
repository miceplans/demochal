import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applicationEmails, applications, challenges } from '../../db/schema.js';
import { ApplicationEmailsService, applicationResult } from './application-emails.service.js';

const configured = vi.hoisted(() => ({ value: true }));
vi.mock('../notifications/email/notification-email.js', () => ({
  isEmailDeliveryConfigured: () => configured.value,
}));

const past = new Date(Date.now() - 60_000);
const future = new Date(Date.now() + 60_000);
const dto = {
  challengeId: 'challenge-1',
  applicationIds: ['app-1', 'app-2'],
  subject: '결과 안내',
  body: '{이름}님 {결과}',
  publishResult: true,
  requestId: 'request-1',
};
const rows = [
  { id: 'app-1', evaluation: 'pass', status: 'pending' },
  { id: 'app-2', evaluation: 'fail', status: 'reviewing' },
];

function setup(
  options: {
    challenge?: { status: string; endDate: Date } | null;
    rows?: typeof rows;
    inserted?: { id: string }[];
  } = {},
) {
  const challenge =
    options.challenge === undefined ? { status: 'published', endDate: past } : options.challenge;
  const updateSet = vi.fn(() => ({ where: vi.fn().mockResolvedValue(undefined) }));
  const values = vi.fn((_rows: unknown) => ({
    onConflictDoNothing: () => ({
      returning: vi
        .fn()
        .mockResolvedValue(options.inserted ?? [{ id: 'mail-1' }, { id: 'mail-2' }]),
    }),
  }));
  const tx: any = {
    select: () => ({
      from: (table: unknown) => {
        if (table === challenges) {
          const limit = vi.fn().mockResolvedValue(challenge ? [challenge] : []);
          return { innerJoin: () => ({ where: () => ({ limit }) }) };
        }
        expect(table).toBe(applications);
        const lock = vi.fn().mockResolvedValue(options.rows ?? rows);
        return { where: () => ({ orderBy: () => ({ for: lock }) }) };
      },
    }),
    insert: vi.fn((table: unknown) => {
      expect(table).toBe(applicationEmails);
      return { values };
    }),
    update: vi.fn(() => ({ set: updateSet })),
  };
  const outbox = { enqueue: vi.fn().mockResolvedValue(undefined) };
  const db: any = { transaction: (run: (tx: unknown) => unknown) => run(tx) };
  return {
    service: new ApplicationEmailsService(db, outbox as never),
    tx,
    values,
    updateSet,
    outbox,
  };
}

describe('ApplicationEmailsService.send', () => {
  beforeEach(() => {
    configured.value = true;
  });

  it('지원자별 발송 기록과 outbox를 만들고 결과를 신청 상태에 반영한다', async () => {
    const { service, values, updateSet, outbox, tx } = setup();
    await expect(service.send(dto, 'owner-1')).resolves.toEqual({ queued: 2 });
    expect(values.mock.calls[0]?.[0]).toEqual([
      expect.objectContaining({ applicationId: 'app-1', result: 'pass', requestId: 'request-1' }),
      expect.objectContaining({ applicationId: 'app-2', result: 'fail', sentByUserId: 'owner-1' }),
    ]);
    expect(updateSet.mock.calls).toEqual([[{ status: 'accepted' }], [{ status: 'rejected' }]]);
    expect(outbox.enqueue.mock.calls).toEqual([
      [tx, 'application.email', { applicationEmailId: 'mail-1' }],
      [tx, 'application.email', { applicationEmailId: 'mail-2' }],
    ]);
  });

  it('publishResult가 false면 신청 상태를 바꾸지 않는다', async () => {
    const { service, tx } = setup();
    await service.send({ ...dto, publishResult: false }, 'owner-1');
    expect(tx.update).not.toHaveBeenCalled();
  });

  it('같은 requestId의 재시도는 다시 발송하지 않는다', async () => {
    const { service, outbox, tx } = setup({ inserted: [] });
    await expect(service.send(dto, 'owner-1')).resolves.toEqual({ queued: 2 });
    expect(outbox.enqueue).not.toHaveBeenCalled();
    expect(tx.update).not.toHaveBeenCalled();
  });

  it('접수 중이면 거부하고, 조기 마감한 공고는 마감일 전이어도 허용한다', async () => {
    const open = setup({ challenge: { status: 'published', endDate: future } });
    await expect(open.service.send(dto, 'owner-1')).rejects.toThrow(ConflictException);
    expect(open.tx.insert).not.toHaveBeenCalled();
    const closed = setup({ challenge: { status: 'closed', endDate: future } });
    await expect(closed.service.send(dto, 'owner-1')).resolves.toEqual({ queued: 2 });
  });

  it('소유하지 않은 공고와 이 공고에 없는 지원서는 거부한다', async () => {
    await expect(setup({ challenge: null }).service.send(dto, 'other')).rejects.toThrow(
      NotFoundException,
    );
    const partial = setup({ rows: rows.slice(0, 1) });
    await expect(partial.service.send(dto, 'owner-1')).rejects.toThrow(BadRequestException);
    expect(partial.tx.insert).not.toHaveBeenCalled();
  });

  it('미정 지원자에게는 {결과}가 든 메일을 보낼 수 없지만 일반 안내는 보낼 수 있다', async () => {
    const undecided = [rows[0]!, { id: 'app-2', evaluation: 'undecided', status: 'pending' }];
    await expect(setup({ rows: undecided }).service.send(dto, 'owner-1')).rejects.toThrow(
      BadRequestException,
    );
    const notice = setup({ rows: undecided });
    await notice.service.send({ ...dto, body: '발표가 연기됐습니다.' }, 'owner-1');
    expect(notice.updateSet.mock.calls).toEqual([[{ status: 'accepted' }]]);
  });

  it('메일 발송이 설정되지 않으면 조용히 넘기지 않고 503을 낸다', async () => {
    configured.value = false;
    await expect(setup().service.send(dto, 'owner-1')).rejects.toThrow(ServiceUnavailableException);
  });
});

it('평가가 없으면 합격·불합격 신청 상태를 결과로 본다', () => {
  expect(applicationResult({ evaluation: 'undecided', status: 'accepted' })).toBe('pass');
  expect(applicationResult({ evaluation: 'fail', status: 'accepted' })).toBe('fail');
  expect(applicationResult({ evaluation: 'undecided', status: 'reviewing' })).toBe('undecided');
});
