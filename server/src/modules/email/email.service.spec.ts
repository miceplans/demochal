import { describe, expect, it, vi } from 'vitest';
import { SQL } from 'drizzle-orm';
import { emailMessages } from '../../db/schema.js';
import { EmailService } from './email.service.js';

/** inArray 호출을 기록해 스레드 후보 쿼리가 링크 헤더로 좁혀지는지 검증한다. */
const inArrayCalls = vi.hoisted(() => [] as Array<{ column: unknown; value: unknown }>);

vi.mock('drizzle-orm', async (importActual) => {
  const actual = await importActual<typeof import('drizzle-orm')>();
  return {
    ...actual,
    inArray: (column: unknown, value: unknown) => {
      inArrayCalls.push({ column, value });
      return { op: 'inArray', column, value };
    },
  };
});

function createDatabase(results: unknown[]) {
  let index = 0;
  return {
    select: vi.fn(() => {
      const result = results[index++] ?? [];
      const builder = {
        from: vi.fn(() => builder),
        where: vi.fn(() => (index === 3 ? Promise.resolve(result) : builder)),
        limit: vi.fn(() => Promise.resolve(result)),
        orderBy: vi.fn(() => Promise.resolve(result)),
      };
      return builder;
    }),
  } as never;
}

function createService(results: unknown[]) {
  return new EmailService(createDatabase(results), {} as never);
}

const thread = {
  id: 'thread-1',
  subject: '문의',
  status: 'open',
  createdAt: new Date('2026-10-07T00:00:00.000Z'),
  updatedAt: new Date('2026-10-07T00:00:00.000Z'),
};

function message(overrides: Record<string, unknown>) {
  return {
    id: 'message-1',
    threadId: 'thread-1',
    direction: 'INBOUND',
    messageId: 'message-1@example.com',
    sesMessageId: null,
    inReplyTo: null,
    references: null,
    fromAddress: 'customer@example.com',
    toAddresses: ['help@semochall.com'],
    ccAddresses: [],
    subject: '문의',
    textBody: '도와주세요',
    htmlBody: null,
    s3ObjectKey: null,
    deliveryStatus: 'RECEIVED',
    sentAt: new Date('2026-10-07T00:00:00.000Z'),
    receivedAt: new Date('2026-10-07T00:00:00.000Z'),
    createdAt: new Date('2026-10-07T00:00:00.000Z'),
    ...overrides,
  };
}

describe('EmailService.getThread', () => {
  it('returns the sender address for an inbound thread', async () => {
    const service = createService([[thread], [message({})], []]);

    await expect(service.getThread('thread-1')).resolves.toMatchObject({
      customerEmail: 'customer@example.com',
    });
  });

  it('returns the recipient address for an outbound-only thread', async () => {
    const service = createService([
      [thread],
      [
        message({
          direction: 'OUTBOUND',
          fromAddress: 'help@semochall.com',
          toAddresses: ['recipient@example.com'],
        }),
      ],
      [],
    ]);

    await expect(service.getThread('thread-1')).resolves.toMatchObject({
      customerEmail: 'recipient@example.com',
    });
  });

  it('returns an empty address when the thread has no address', async () => {
    const service = createService([
      [thread],
      [message({ direction: 'OUTBOUND', toAddresses: [] })],
      [],
    ]);

    await expect(service.getThread('thread-1')).resolves.toMatchObject({ customerEmail: '' });
  });
});

describe('EmailService.sendReply', () => {
  function createReplyService(messages: Array<Record<string, unknown>>, customerEmail?: string) {
    const inserted: Array<Record<string, unknown>> = [];
    const outboxService = { enqueue: vi.fn() };
    const tx = {
      insert: vi.fn(() => ({
        values: (value: Record<string, unknown>) => ({
          returning: async () => {
            inserted.push(value);
            return [{ id: 'reply-1', ...value }];
          },
        }),
      })),
      update: vi.fn(() => ({ set: () => ({ where: async () => undefined }) })),
    };
    const db = { transaction: (callback: (transaction: typeof tx) => unknown) => callback(tx) };
    const service = new EmailService(db as never, outboxService as never);
    vi.spyOn(service, 'getThread').mockResolvedValue({
      id: 'thread-1',
      subject: '문의',
      customerEmail: customerEmail ?? 'Customer <customer@example.com>',
      messages,
    } as never);
    return { service, inserted, outboxService };
  }

  it('replies to the latest outbound message when a new thread has no inbound email', async () => {
    const { service, inserted, outboxService } = createReplyService([
      {
        direction: 'outbound',
        messageId: 'initial@example.com',
        references: [],
        fromAddress: 'help@semochall.com',
        toAddresses: ['Customer <customer@example.com>'],
      },
    ]);

    await service.sendReply('thread-1', '추가 안내입니다.', '');

    expect(inserted[0]).toMatchObject({
      threadId: 'thread-1',
      inReplyTo: 'initial@example.com',
      references: 'initial@example.com',
      toAddresses: ['customer@example.com'],
      deliveryStatus: 'QUEUED',
    });
    expect(outboxService.enqueue).toHaveBeenCalledWith(expect.anything(), 'support.email', {
      messageId: 'reply-1',
    });
  });

  it('keeps replying to the latest inbound email when the thread has one', async () => {
    const { service, inserted } = createReplyService([
      {
        direction: 'outbound',
        messageId: 'initial@example.com',
        references: [],
        fromAddress: 'help@semochall.com',
        toAddresses: ['other@example.com'],
      },
      {
        direction: 'inbound',
        messageId: 'customer-reply@example.com',
        references: ['initial@example.com'],
        fromAddress: 'Customer <customer@example.com>',
        toAddresses: ['help@semochall.com'],
      },
    ]);

    await service.sendReply('thread-1', '답변입니다.', '');

    expect(inserted[0]).toMatchObject({
      inReplyTo: 'customer-reply@example.com',
      references: 'initial@example.com customer-reply@example.com',
      toAddresses: ['customer@example.com'],
    });
  });

  it('rejects a thread without a customer address', async () => {
    const { service, inserted, outboxService } = createReplyService(
      [
        {
          direction: 'outbound',
          messageId: 'initial@example.com',
          references: [],
          fromAddress: 'help@semochall.com',
          toAddresses: [],
        },
      ],
      '',
    );

    await expect(service.sendReply('thread-1', '추가 안내입니다.', '')).rejects.toThrow(
      '받는 사람 주소가 없어 답장할 수 없습니다.',
    );
    expect(inserted).toHaveLength(0);
    expect(outboxService.enqueue).not.toHaveBeenCalled();
  });

  it('still sends to the shown address when no message has a Message-ID', async () => {
    const { service, inserted, outboxService } = createReplyService([
      {
        direction: 'outbound',
        messageId: null,
        references: [],
        fromAddress: 'help@semochall.com',
        toAddresses: ['customer@example.com'],
      },
    ]);

    await service.sendReply('thread-1', '추가 안내입니다.', '');

    expect(inserted[0]).toMatchObject({
      inReplyTo: null,
      references: null,
      toAddresses: ['customer@example.com'],
    });
    expect(outboxService.enqueue).toHaveBeenCalled();
  });
});

describe('EmailService.ingestInbound', () => {
  const inbound = {
    messageId: '<new-1@example.com>',
    inReplyTo: '<reply-1@example.com>',
    references: ['<ref-2@example.com>'],
    from: 'customer@example.com',
    to: 'help@semochall.com',
    subject: '문의',
    text: '도와주세요',
    sentAt: '2026-10-13T00:00:00.000Z',
  };

  function createIngestDb(linked: Array<{ messageId: string | null; threadId: string }>) {
    const insertReturning = (rows: unknown[]) => ({
      values: () => ({ returning: async () => rows }),
    });
    const tx: any = {
      update: vi.fn(() => ({
        set: () => ({
          where: () => ({ returning: async () => [{ id: 'thread-9' }] }),
        }),
      })),
      // 첫 insert는 thread 생성, 두 번째는 message 저장이다.
      insert: vi
        .fn()
        .mockReturnValueOnce(insertReturning([{ id: 'thread-9' }]))
        .mockReturnValue(insertReturning([{ id: 'msg-1' }])),
    };
    // 첫 select는 messageId 중복 검사(.where().limit()), 이어지는 select는
    // 스레드 후보 조회(.where()를 await)다.
    const duplicateBuilder: any = {
      from: vi.fn(),
      where: vi.fn(),
      limit: vi.fn(() => Promise.resolve([])),
    };
    duplicateBuilder.from.mockReturnValue(duplicateBuilder);
    duplicateBuilder.where.mockReturnValue(duplicateBuilder);
    const linkedWhere = vi.fn(() => Promise.resolve(linked));
    const linkedBuilder: any = {
      from: vi.fn(() => linkedBuilder),
      where: linkedWhere,
    };
    const db: any = {
      select: vi
        .fn()
        .mockImplementationOnce(() => duplicateBuilder)
        .mockImplementation(() => linkedBuilder),
      transaction: vi.fn((cb: (txArg: unknown) => unknown) => cb(tx)),
    };
    return { db, tx, linkedWhere };
  }

  it('resolves the thread with a targeted query on the link headers only', async () => {
    const { db, tx, linkedWhere } = createIngestDb([
      { messageId: 'reply-1@example.com', threadId: 'thread-9' },
    ]);
    const service = new EmailService(db, {} as never);

    await expect(service.ingestInbound(inbound)).resolves.toEqual({
      duplicate: false,
      threadId: 'thread-9',
      messageId: 'new-1@example.com',
    });

    // 전체 테이블 스캔 대신 in-reply-to/references 정규화 값(±앵글 브래킷, 소문자)으로만
    // 조회하고, 저장된 message_id는 lower()로 비교한다.
    const linkedCall = inArrayCalls.find(
      (call) => Array.isArray(call.value) && call.value.length === 4,
    );
    expect(linkedCall?.value).toEqual([
      'reply-1@example.com',
      '<reply-1@example.com>',
      'ref-2@example.com',
      '<ref-2@example.com>',
    ]);
    expect(linkedCall?.column).not.toBe(emailMessages.messageId);
    expect(linkedCall?.column).toBeInstanceOf(SQL);
    expect(linkedWhere).toHaveBeenCalled();
    expect(tx.update).toHaveBeenCalled();
    expect(tx.insert).toHaveBeenCalled();
  });

  it('lowercases mixed-case link headers before matching stored message ids', async () => {
    const { db } = createIngestDb([]);
    const service = new EmailService(db, {} as never);
    inArrayCalls.length = 0;

    const mixed = {
      ...inbound,
      inReplyTo: '<Reply-1@Example.COM>',
      references: ['<Ref-2@Example.com>'],
    };
    await service.ingestInbound(mixed);

    const linkedCall = inArrayCalls.find(
      (call) => Array.isArray(call.value) && call.value.length === 4,
    );
    expect(linkedCall?.value).toEqual([
      'reply-1@example.com',
      '<reply-1@example.com>',
      'ref-2@example.com',
      '<ref-2@example.com>',
    ]);
  });

  it('creates a new thread when no link header matches and skips the candidate query', async () => {
    const { db, tx } = createIngestDb([]);
    const service = new EmailService(db, {} as never);
    inArrayCalls.length = 0;

    await expect(
      service.ingestInbound({ ...inbound, inReplyTo: undefined, references: [] }),
    ).resolves.toEqual({
      duplicate: false,
      threadId: 'thread-9',
      messageId: 'new-1@example.com',
    });

    expect(inArrayCalls).toHaveLength(0);
    // 기존 스레드가 없으므로 update 대신 신규 thread insert 경로다.
    expect(tx.update).not.toHaveBeenCalled();
    expect(tx.insert).toHaveBeenCalled();
  });

  it('puts a new thread received at news@ in the promotion mailbox', async () => {
    const { db, tx } = createIngestDb([]);
    const values = vi.fn(() => ({ returning: async () => [{ id: 'thread-9' }] }));
    tx.insert = vi.fn(() => ({ values }));
    await new EmailService(db, {} as never).ingestInbound({
      ...inbound,
      inReplyTo: undefined,
      references: [],
      to: '세모챌 <news@semochall.com>',
    });
    expect(values).toHaveBeenNthCalledWith(1, { subject: '문의', mailbox: 'promotion' });
  });

  it('acknowledges a duplicate messageId without touching threads or messages', async () => {
    const tx: any = { update: vi.fn(), insert: vi.fn() };
    const db: any = {
      select: vi.fn(() => {
        const builder: any = {
          from: vi.fn(),
          where: vi.fn(),
          limit: vi.fn(() => Promise.resolve([{ id: 'existing-msg' }])),
        };
        builder.from.mockReturnValue(builder);
        builder.where.mockReturnValue(builder);
        return builder;
      }),
      transaction: vi.fn(),
    };
    const service = new EmailService(db, {} as never);

    await expect(service.ingestInbound(inbound)).resolves.toEqual({
      duplicate: true,
      messageId: 'new-1@example.com',
    });
    expect(db.transaction).not.toHaveBeenCalled();
    expect(tx.insert).not.toHaveBeenCalled();
  });
});
