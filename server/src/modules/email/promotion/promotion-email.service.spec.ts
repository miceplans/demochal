import { describe, expect, it, vi } from 'vitest';
import { PromotionEmailService } from './promotion-email.service.js';

/** 고유 제약이 있는 promotion_emails를 흉내 낸다. */
function createService() {
  const sent = new Set<unknown>();
  const inserted: Array<Record<string, unknown>> = [];
  const tx = {
    insert: () => ({
      values: (value: Record<string, unknown>) => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            if (sent.has(value.recipientEmail)) return [];
            sent.add(value.recipientEmail);
            return [{ id: 'record-1' }];
          },
        }),
        returning: async () => {
          inserted.push(value);
          return [{ id: `row-${inserted.length}` }];
        },
      }),
    }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  };
  const enqueue = vi.fn();
  const db = { transaction: (callback: (value: typeof tx) => unknown) => callback(tx) };
  return {
    service: new PromotionEmailService(db as never, { enqueue } as never),
    inserted,
    enqueue,
  };
}

describe('PromotionEmailService.enqueue', () => {
  it('queues the themed mail from news@', async () => {
    const { service, inserted, enqueue } = createService();
    await expect(service.enqueue({ email: 'host@example.com', theme: 'sports' })).resolves.toBe(
      'queued',
    );
    expect(inserted[0]).toMatchObject({ mailbox: 'promotion' });
    expect(inserted[1]).toMatchObject({
      fromAddress: 'news@semochall.com',
      toAddresses: ['host@example.com'],
      subject: '(광고) [세모챌] 진행 중인 대회 공고, 세모챌에서 한 번 더 알려 보세요',
    });
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it('never sends twice to one address, even for another theme or letter case', async () => {
    const { service, enqueue } = createService();
    await service.enqueue({ email: 'host@example.com', theme: 'sports' });
    await expect(service.enqueue({ email: ' Host@Example.com ', theme: 'it' })).resolves.toBe(
      'already_sent',
    );
    expect(enqueue).toHaveBeenCalledTimes(1);
  });
});
