import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../../config/env.js';
import { PushSubscriptionsService } from './push-subscriptions.service.js';

const original = {
  vapidPublicKey: env.vapidPublicKey,
  vapidPrivateKey: env.vapidPrivateKey,
  vapidSubject: env.vapidSubject,
};
const enable = () =>
  Object.assign(env, {
    vapidPublicKey: 'pub',
    vapidPrivateKey: 'priv',
    vapidSubject: 'mailto:ops@example.com',
  });

function createDb() {
  const onConflictDoUpdate = vi.fn().mockResolvedValue(undefined);
  const values = vi.fn(() => ({ onConflictDoUpdate }));
  return {
    values,
    onConflictDoUpdate,
    db: { insert: vi.fn(() => ({ values })), delete: vi.fn() } as any,
  };
}

const dto = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  keys: { p256dh: 'p', auth: 'a' },
};

describe('PushSubscriptionsService', () => {
  afterEach(() => Object.assign(env, original));

  it('reports disabled config and refuses subscriptions without VAPID keys', async () => {
    Object.assign(env, { vapidPublicKey: '', vapidPrivateKey: '', vapidSubject: '' });
    const { db } = createDb();
    const service = new PushSubscriptionsService(db);
    expect(service.getConfig()).toEqual({ enabled: false, publicKey: null });
    await expect(service.save('u1', dto)).rejects.toThrow(ServiceUnavailableException);
  });

  it('upserts by endpoint so a re-login moves the device to the new account', async () => {
    enable();
    const { db, values, onConflictDoUpdate } = createDb();
    const service = new PushSubscriptionsService(db);

    expect(service.getConfig()).toEqual({ enabled: true, publicKey: 'pub' });
    await service.save('u1', dto);

    expect(values).toHaveBeenCalledWith({
      userId: 'u1',
      endpoint: dto.endpoint,
      p256dh: 'p',
      auth: 'a',
    });
    expect(onConflictDoUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ set: { userId: 'u1', p256dh: 'p', auth: 'a' } }),
    );
  });

  it('rejects endpoints outside the push-service allowlist', async () => {
    enable();
    const { db } = createDb();
    await expect(
      new PushSubscriptionsService(db).save('u1', { ...dto, endpoint: 'https://10.0.0.1/x' }),
    ).rejects.toThrow(BadRequestException);
    expect(db.insert).not.toHaveBeenCalled();
  });
});
