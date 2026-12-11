import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../common/http/fetch-json.js', () => ({ fetchJson: vi.fn() }));

const { fetchJson } = await import('../../../common/http/fetch-json.js');
const { env } = await import('../../../config/env.js');
const { NotificationsService } = await import('../notifications.service.js');
const { AlimtalkDeliveryService } = await import('./alimtalk-delivery.service.js');
const { SolapiClient } = await import('./solapi.client.js');
const { NOTIFICATION_ALIMTALK_EVENT, alimtalkKindFor, normalizeKoreanMobile } =
  await import('./alimtalk-config.js');

const original = { ...env };
beforeEach(() => {
  Object.assign(env, {
    solapiApiKey: 'key',
    solapiApiSecret: 'secret',
    kakaoChannelPfId: 'PF1',
    alimtalkTemplateIds: { team_accepted: 'T-ACC', content_rejected: 'T-REJ' },
  });
});
afterEach(() => {
  Object.assign(env, original);
  vi.mocked(fetchJson).mockReset();
});

describe('normalizeKoreanMobile', () => {
  it.each([
    ['+82 10-1234-5678', '01012345678'],
    ['+82 010-1234-5678', '01012345678'],
    ['010-1234-5678', '01012345678'],
    ['+82 2-123-4567', null],
    ['+1 415-555-0100', null],
    ['', null],
  ])('%s → %s', (raw, expected) => expect(normalizeKoreanMobile(raw)).toBe(expected));
});

describe('alimtalkKindFor', () => {
  it.each([
    ['team_matching', { applicantUserId: 'u' }, 'team_applicant'],
    ['team_matching', { applicantUserId: 'u', inviteAccepted: true }, null],
    ['team_matching', { invitedUserId: 'u' }, 'team_invited'],
    ['team_matching', { status: 'accepted' }, 'team_accepted'],
    ['team_matching', { status: 'rejected' }, 'team_rejected'],
    ['verification.result', { status: 'verified' }, 'verification_approved'],
    ['verification.result', { status: 'rejected' }, 'verification_rejected'],
    ['content.rejected', {}, 'content_rejected'],
    ['deadline', {}, null],
  ])('%s %o → %s', (type, payload, expected) =>
    expect(alimtalkKindFor(type, payload)).toBe(expected),
  );
});

describe('NotificationsService alimtalk outbox', () => {
  function run(type: string, payload: Record<string, unknown>) {
    const tx = {
      insert: () => ({ values: () => ({ returning: async () => [{ id: 'n1' }] }) }),
      execute: async () => [],
    };
    const db = {
      transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
      select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
    };
    const enqueue = vi.fn();
    return new NotificationsService(db as never, { enqueue } as never)
      .create('u1', type, payload)
      .then(() => enqueue.mock.calls.filter((call) => call[1] === NOTIFICATION_ALIMTALK_EVENT))
      .then((calls) => calls.map((call) => call[2]));
  }

  it('enqueues only the notification id', async () => {
    expect(await run('team_matching', { status: 'accepted' })).toEqual([{ notificationId: 'n1' }]);
  });

  it('does not enqueue without keys, without an approved template, or for other types', async () => {
    expect(await run('team_matching', { status: 'rejected' })).toEqual([]);
    expect(await run('deadline', {})).toEqual([]);
    env.solapiApiKey = '';
    expect(await run('team_matching', { status: 'accepted' })).toEqual([]);
  });
});

describe('AlimtalkDeliveryService', () => {
  const recipient = {
    type: 'team_matching',
    payload: { teamId: 't1', status: 'accepted', chatLink: 'https://open.kakao.com/o/x' },
    name: '홍길동',
    phone: '01012345678',
    phoneVerifiedAt: new Date(),
    suspended: false,
    withdrawnAt: null,
  };

  function setup(row: Record<string, unknown> | undefined) {
    const limit = vi
      .fn()
      .mockResolvedValueOnce(row ? [row] : [])
      .mockResolvedValueOnce([{ title: '해커톤 팀' }]);
    const chain = { innerJoin: () => chain, where: () => ({ limit }) };
    const db = { select: () => ({ from: () => chain }) };
    const sendAlimtalk = vi.fn().mockResolvedValue(undefined);
    return {
      service: new AlimtalkDeliveryService(db as never, { sendAlimtalk } as never),
      sendAlimtalk,
    };
  }

  it('sends the team title without the chat link', async () => {
    const { service, sendAlimtalk } = setup(recipient);
    await service.deliver({ notificationId: 'n1' });
    expect(sendAlimtalk).toHaveBeenCalledWith({
      to: '01012345678',
      templateId: 'T-ACC',
      variables: { 이름: '홍길동', 팀명: '해커톤 팀' },
    });
  });

  it('never sends the free-text rejection reason', async () => {
    const { service, sendAlimtalk } = setup({
      ...recipient,
      type: 'content.rejected',
      payload: { title: '공모전', reason: '비공개 사유' },
    });
    await service.deliver({ notificationId: 'n1' });
    expect(sendAlimtalk).toHaveBeenCalledWith({
      to: '01012345678',
      templateId: 'T-REJ',
      variables: { 이름: '홍길동', 제목: '공모전' },
    });
  });

  it.each([
    ['notification is gone', undefined],
    ['no phone', { ...recipient, phone: null }],
    ['unverified phone', { ...recipient, phoneVerifiedAt: null }],
    ['suspended', { ...recipient, suspended: true }],
    ['withdrawn', { ...recipient, withdrawnAt: new Date() }],
    ['template not approved', { ...recipient, payload: { status: 'rejected' } }],
  ])('skips when %s', async (_, row) => {
    const { service, sendAlimtalk } = setup(row);
    await service.deliver({ notificationId: 'n1' });
    expect(sendAlimtalk).not.toHaveBeenCalled();
  });

  it('rethrows so the outbox retries', async () => {
    const { service, sendAlimtalk } = setup(recipient);
    sendAlimtalk.mockRejectedValue(new Error('Solapi request failed (500)'));
    await expect(service.deliver({ notificationId: 'n1' })).rejects.toThrow('500');
  });
});

describe('SolapiClient', () => {
  const message = { to: '01012345678', templateId: 'T', variables: { 이름: '홍길동' } };
  const respond = (ok: boolean, status: number, body: unknown) =>
    vi.mocked(fetchJson).mockResolvedValue({ ok, status, json: async () => body });

  it('signs the request and wraps variables', async () => {
    respond(true, 200, { failedMessageList: [] });
    await new SolapiClient().sendAlimtalk(message);

    const [url, options] = vi.mocked(fetchJson).mock.calls[0]!;
    expect(url).toBe('https://api.solapi.com/messages/v4/send-many/detail');
    const match = /^HMAC-SHA256 apiKey=key, date=(\S+), salt=(\w{32}), signature=(\w{64})$/.exec(
      options!.headers!.authorization!,
    );
    expect(match?.[3]).toBe(
      createHmac('sha256', 'secret')
        .update(match![1]! + match![2]!)
        .digest('hex'),
    );
    expect(JSON.parse(options!.body!)).toEqual({
      messages: [
        {
          to: '01012345678',
          type: 'ATA',
          kakaoOptions: {
            pfId: 'PF1',
            templateId: 'T',
            disableSms: true,
            variables: { '#{이름}': '홍길동' },
          },
        },
      ],
    });
  });

  it('fails on HTTP errors and rejected messages without leaking the phone number', async () => {
    respond(false, 401, {});
    await expect(new SolapiClient().sendAlimtalk(message)).rejects.toThrow('(401)');
    respond(true, 200, { failedMessageList: [{ statusCode: '3040', to: '01012345678' }] });
    const error = await new SolapiClient().sendAlimtalk(message).catch((e: Error) => e);
    expect(String(error)).toContain('3040');
    expect(String(error)).not.toContain('01012345678');
  });
});
