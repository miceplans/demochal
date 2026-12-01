import { afterEach, describe, expect, it, vi } from 'vitest';

const sendNotification = vi.fn();
vi.mock('web-push', () => {
  class WebPushError extends Error {
    constructor(public statusCode: number) {
      super('push failed');
    }
  }
  return { default: { sendNotification }, WebPushError };
});

const { WebPushError } = (await import('web-push')) as unknown as {
  WebPushError: new (statusCode: number) => Error;
};
const { PushDeliveryService } = await import('./push-delivery.service.js');
const { DispatchRetryError } = await import('../../../outbox/outbox-relay.service.js');

function createDb(subscriptions: Array<{ id: string; endpoint: string }>, notification = true) {
  const limit = vi.fn().mockResolvedValue(notification ? [{ userId: 'u1' }] : []);
  let selects = 0;
  const deleteWhere = vi.fn().mockResolvedValue(undefined);
  const db: any = {
    select: vi.fn(() => {
      selects += 1;
      const first = selects === 1;
      return {
        from: () => ({
          where: first
            ? () => ({ limit })
            : () =>
                Promise.resolve(
                  subscriptions.map((s) => ({ ...s, p256dh: 'p', auth: 'a', userId: 'u1' })),
                ),
        }),
      };
    }),
    delete: vi.fn(() => ({ where: deleteWhere })),
  };
  return { db, deleteWhere };
}

const fcm = (id: string) => ({ id, endpoint: `https://fcm.googleapis.com/fcm/send/${id}` });

describe('PushDeliveryService', () => {
  afterEach(() => sendNotification.mockReset());

  it('sends a generic body without notification content to every subscription', async () => {
    sendNotification.mockResolvedValue({});
    const { db } = createDb([fcm('s1'), fcm('s2')]);

    await new PushDeliveryService(db).deliver({ notificationId: 'n1' });

    expect(sendNotification).toHaveBeenCalledTimes(2);
    const body = JSON.parse(sendNotification.mock.calls[0]?.[1] as string);
    expect(body).toEqual({
      title: '세모챌',
      body: '새 알림이 도착했어요. 눌러서 확인해 보세요.',
      url: '/notifications',
    });
  });

  it('deletes expired subscriptions (404/410) without failing the job', async () => {
    sendNotification.mockRejectedValueOnce(new WebPushError(410)).mockResolvedValueOnce({});
    const { db } = createDb([fcm('gone'), fcm('ok')]);

    await expect(new PushDeliveryService(db).deliver({ notificationId: 'n1' })).resolves.toBe(
      undefined,
    );
    expect(db.delete).toHaveBeenCalledTimes(1);
  });

  it('retries only the devices that failed transiently, with a request timeout', async () => {
    sendNotification.mockImplementation((subscription: { endpoint: string }) =>
      subscription.endpoint.endsWith('/down')
        ? Promise.reject(new WebPushError(500))
        : Promise.resolve({}),
    );
    const { db } = createDb([fcm('ok'), fcm('down')]);

    const error = await new PushDeliveryService(db)
      .deliver({ notificationId: 'n1' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(DispatchRetryError);
    expect((error as InstanceType<typeof DispatchRetryError>).retryPayload).toEqual({
      notificationId: 'n1',
      subscriptionIds: ['down'],
    });
    expect(sendNotification.mock.calls[0]?.[2]).toMatchObject({ timeout: 10_000 });
  });

  it('never calls endpoints outside the allowlist and removes them', async () => {
    const { db } = createDb([{ id: 'bad', endpoint: 'https://169.254.169.254/x' }]);

    await new PushDeliveryService(db).deliver({ notificationId: 'n1' });

    expect(sendNotification).not.toHaveBeenCalled();
    expect(db.delete).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the notification no longer exists', async () => {
    const { db } = createDb([fcm('s1')], false);
    await new PushDeliveryService(db).deliver({ notificationId: 'n1' });
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
