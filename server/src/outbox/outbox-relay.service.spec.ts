import { describe, expect, it, vi } from 'vitest';
import { OutboxRelayService } from './outbox-relay.service.js';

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

describe('OutboxRelayService.dispatch', () => {
  it('hands each pending row to the handler and marks it sent', async () => {
    const { db, set, forUpdate } = createDbStub([
      { id: 'row-1', payload: { notificationId: 'n1' }, attempts: 0 },
    ]);
    const handler = vi.fn().mockResolvedValue(undefined);

    await new OutboxRelayService(db, { sendMessage: vi.fn() } as any).dispatch(
      'notification.push',
      handler,
    );

    expect(forUpdate).toHaveBeenCalledWith('update', { skipLocked: true });
    expect(handler).toHaveBeenCalledWith({ notificationId: 'n1' });
    expect(set).toHaveBeenCalledWith({ status: 'sent', sentAt: expect.any(Date) });
  });

  it('keeps a failing row pending until the max attempt count, then marks it failed', async () => {
    const handler = vi.fn().mockRejectedValue(new Error('push down'));
    const retry = createDbStub([{ id: 'row-1', payload: {}, attempts: 0 }]);
    await new OutboxRelayService(retry.db, {} as any).dispatch('notification.push', handler);
    expect(retry.set).toHaveBeenCalledWith({ attempts: 1, status: 'pending' });

    const last = createDbStub([{ id: 'row-1', payload: {}, attempts: 4 }]);
    await new OutboxRelayService(last.db, {} as any).dispatch('notification.push', handler);
    expect(last.set).toHaveBeenCalledWith({ attempts: 5, status: 'failed' });
  });
});
