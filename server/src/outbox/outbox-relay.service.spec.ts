import { describe, expect, it, vi } from 'vitest';
import { DispatchRetryError, OutboxRelayService } from './outbox-relay.service.js';

function createDbStub(rows: Array<{ id: string; payload: unknown; attempts: number }>) {
  const forUpdate = vi.fn().mockResolvedValue(rows);
  const limit = vi.fn().mockReturnValue({ for: forUpdate });
  const orderBy = vi.fn().mockReturnValue({ limit });
  const where = vi.fn().mockReturnValue({ orderBy });
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });

  const updateWhere = vi.fn().mockResolvedValue(undefined);
  const set = vi.fn().mockReturnValue({ where: updateWhere });
  const update = vi.fn().mockReturnValue({ set });

  const tx = { select, update };
  const db: any = { transaction: vi.fn((fn: (tx: unknown) => unknown) => fn(tx)) };
  return { db, set, updateWhere, forUpdate };
}

describe('OutboxRelayService.relay', () => {
  it('sends every pending row and marks each sent', async () => {
    const rows = [{ id: 'row-1', payload: { verificationId: 'verif-1' }, attempts: 0 }];
    const { db, set } = createDbStub(rows);
    const sqsService = { sendMessage: vi.fn().mockResolvedValue(undefined) };
    const service = new OutboxRelayService(db, sqsService as any);

    await service.relay('verification.submitted', 'https://sqs.example/queue');

    expect(sqsService.sendMessage).toHaveBeenCalledWith('https://sqs.example/queue', {
      verificationId: 'verif-1',
    });
    expect(set).toHaveBeenCalledWith({ status: 'sent', sentAt: expect.any(Date) });
  });

  it('claims pending rows with FOR UPDATE SKIP LOCKED so replicas never share a row', async () => {
    const { db, forUpdate } = createDbStub([]);
    const service = new OutboxRelayService(db, { sendMessage: vi.fn() } as any);

    await service.relay('verification.submitted', 'https://sqs.example/queue');

    expect(forUpdate).toHaveBeenCalledWith('update', { skipLocked: true });
  });

  it('wraps the payload with the outbox event id when includeEventId is set', async () => {
    const rows = [{ id: 'row-9', payload: { notificationId: 'n-1' }, attempts: 0 }];
    const { db } = createDbStub(rows);
    const sqsService = { sendMessage: vi.fn().mockResolvedValue(undefined) };
    const service = new OutboxRelayService(db, sqsService as any);

    await service.relay('notification.email', 'https://sqs.example/emails', 10, {
      includeEventId: true,
    });

    expect(sqsService.sendMessage).toHaveBeenCalledWith('https://sqs.example/emails', {
      eventId: 'row-9',
      payload: { notificationId: 'n-1' },
    });
  });

  it('does nothing when there are no pending rows', async () => {
    const { db } = createDbStub([]);
    const sqsService = { sendMessage: vi.fn() };
    const service = new OutboxRelayService(db, sqsService as any);

    await service.relay('verification.submitted', 'https://sqs.example/queue');

    expect(sqsService.sendMessage).not.toHaveBeenCalled();
  });

  it('bumps attempts and stays pending when the send fails', async () => {
    const rows = [{ id: 'row-1', payload: { verificationId: 'verif-1' }, attempts: 1 }];
    const { db, set } = createDbStub(rows);
    const sqsService = { sendMessage: vi.fn().mockRejectedValue(new Error('SQS unavailable')) };
    const service = new OutboxRelayService(db, sqsService as any);

    await service.relay('verification.submitted', 'https://sqs.example/queue');

    expect(set).toHaveBeenCalledWith({ attempts: 2, status: 'pending' });
  });

  it('marks a row failed once it hits the max attempt count', async () => {
    const rows = [{ id: 'row-1', payload: { verificationId: 'verif-1' }, attempts: 4 }];
    const { db, set } = createDbStub(rows);
    const sqsService = { sendMessage: vi.fn().mockRejectedValue(new Error('SQS unavailable')) };
    const service = new OutboxRelayService(db, sqsService as any);

    await service.relay('verification.submitted', 'https://sqs.example/queue');

    expect(set).toHaveBeenCalledWith({ attempts: 5, status: 'failed' });
  });
});

function createDispatchDbStub(rows: Array<{ id: string; payload: unknown; attempts: number }>) {
  const forUpdate = vi.fn().mockResolvedValue(rows);
  const limit = vi.fn().mockReturnValue({ for: forUpdate });
  const orderBy = vi.fn().mockReturnValue({ limit });
  const where = vi.fn().mockReturnValue({ orderBy });
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });

  // 클레임(트랜잭션 안)과 정산(트랜잭션 밖) update를 구분해 기록한다.
  const claimSet = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) });
  const settleSet = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) });
  const tx = { select, update: vi.fn().mockReturnValue({ set: claimSet }) };
  let inTx = false;
  const db: any = {
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => {
      inTx = true;
      try {
        return await fn(tx);
      } finally {
        inTx = false;
      }
    }),
    update: vi.fn().mockReturnValue({ set: settleSet }),
  };
  return { db, claimSet, settleSet, forUpdate, isInTx: () => inTx };
}

describe('OutboxRelayService.dispatch', () => {
  it('claims rows with a lease in a short transaction and runs the handler outside it', async () => {
    const stub = createDispatchDbStub([
      { id: 'row-1', payload: { notificationId: 'n1' }, attempts: 0 },
    ]);
    let ranInTx: boolean | undefined;
    const handler = vi.fn(async () => {
      ranInTx = stub.isInTx();
    });

    await new OutboxRelayService(stub.db, { sendMessage: vi.fn() } as any).dispatch(
      'notification.push',
      handler,
    );

    expect(stub.forUpdate).toHaveBeenCalledWith('update', { skipLocked: true });
    expect(stub.claimSet).toHaveBeenCalledWith({
      attempts: expect.anything(),
      nextAttemptAt: expect.any(Date),
    });
    expect(handler).toHaveBeenCalledWith({ notificationId: 'n1' });
    expect(ranInTx).toBe(false);
    expect(stub.settleSet).toHaveBeenCalledWith({
      status: 'sent',
      sentAt: expect.any(Date),
      nextAttemptAt: null,
    });
  });

  it('backs off a failing row, then marks it failed at the max attempt count', async () => {
    const handler = vi.fn().mockRejectedValue(new Error('push down'));
    const retry = createDispatchDbStub([{ id: 'row-1', payload: {}, attempts: 0 }]);
    const before = Date.now();
    await new OutboxRelayService(retry.db, {} as any).dispatch('notification.push', handler);
    const retrySet = retry.settleSet.mock.calls[0]?.[0];
    expect(retrySet.status).toBe('pending');
    expect(retrySet.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(before + 30_000);
    expect(retrySet).not.toHaveProperty('payload');

    const last = createDispatchDbStub([{ id: 'row-1', payload: {}, attempts: 4 }]);
    await new OutboxRelayService(last.db, {} as any).dispatch('notification.push', handler);
    expect(last.settleSet).toHaveBeenCalledWith({ status: 'failed', nextAttemptAt: null });
  });

  it('replaces the payload with the remaining work on a partial failure', async () => {
    const stub = createDispatchDbStub([
      { id: 'row-1', payload: { notificationId: 'n1' }, attempts: 0 },
    ]);
    const handler = vi
      .fn()
      .mockRejectedValue(
        new DispatchRetryError('partial', { notificationId: 'n1', subscriptionIds: ['s2'] }),
      );

    await new OutboxRelayService(stub.db, {} as any).dispatch('notification.push', handler);

    expect(stub.settleSet.mock.calls[0]?.[0]).toMatchObject({
      status: 'pending',
      payload: { notificationId: 'n1', subscriptionIds: ['s2'] },
    });
  });

  it('fails a row reclaimed after its lease expired past the max attempts without retrying', async () => {
    const stub = createDispatchDbStub([{ id: 'row-1', payload: {}, attempts: 5 }]);
    const handler = vi.fn();

    await new OutboxRelayService(stub.db, {} as any).dispatch('notification.push', handler);

    expect(handler).not.toHaveBeenCalled();
    expect(stub.settleSet).toHaveBeenCalledWith({ status: 'failed', nextAttemptAt: null });
  });
});
