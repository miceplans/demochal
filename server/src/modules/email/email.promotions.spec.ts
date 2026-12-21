import { describe, expect, it } from 'vitest';
import type { Database } from '../../db/drizzle.provider.js';
import type { OutboxService } from '../../outbox/outbox.service.js';
import { EmailService } from './email.service.js';

function chain(result: unknown) {
  const node: Record<string, unknown> = {};
  for (const key of ['from', 'innerJoin', 'where', 'orderBy']) node[key] = () => node;
  node.then = (resolve: (value: unknown) => unknown) => resolve(result);
  return node;
}

function serviceWith(sent: unknown[], replies: unknown[] = []) {
  const db = { select: () => chain(sent), selectDistinct: () => chain(replies) };
  return new EmailService(db as unknown as Database, {} as OutboxService);
}

const row = (id: string, recipient: string) => ({
  id,
  threadId: `thread-${id}`,
  recipient,
  theme: 'it',
  subject: '(광고) 안내',
  deliveryStatus: 'SENT',
  sentAt: new Date('2026-12-21T05:00:00Z'),
});

describe('EmailService.listPromotions', () => {
  const sent = [row('1', 'a@example.com'), row('2', 'b@example.com')];

  it('회신이 온 메일만 replied로 표시한다', async () => {
    const rows = await serviceWith(sent, [{ threadId: 'thread-2' }]).listPromotions();
    expect(rows.map((item) => item.replied)).toEqual([false, true]);
  });

  it('수신자로 검색한다', async () => {
    const rows = await serviceWith(sent).listPromotions({ q: 'B@example' });
    expect(rows.map((item) => item.id)).toEqual(['2']);
  });
});
