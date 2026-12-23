import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../../config/env.js';
import {
  PROMOTION_DAILY_LIMIT,
  PromotionEmailScanService,
} from './promotion-email-scan.service.js';

const TUESDAY_10_KST = new Date('2026-12-22T01:00:00Z');
const csv = [
  '문의 이메일,접수 마감,이메일 전송여부,적용된 탭',
  ...Array.from({ length: 60 }, (_, i) => `host${i}@example.com,2027-01-31,FALSE,IT/과학`),
].join('\n');
const holiday = (date: string, kind: string) =>
  `BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${date}\r\nDESCRIPTION:${kind}\r\nEND:VEVENT\r\n`;
const ics = [
  holiday('20261224', '기념일\\n기념일을 숨기려면 설정으로 이동하세요.'),
  holiday('20261225', '공휴일'),
  holiday('20270209', '공휴일'),
].join('');

function createService(sentToday = 0, alreadySent: string[] = []) {
  const enqueue = vi.fn(async ({ email }: { email: string }) =>
    alreadySent.includes(email) ? 'already_sent' : 'queued',
  );
  const db = { select: () => ({ from: () => ({ where: async () => [{ value: sentToday }] }) }) };
  return { service: new PromotionEmailScanService(db as never, { enqueue } as never), enqueue };
}

describe('PromotionEmailScanService.scan', () => {
  const originalUrl = env.promotionSheetCsvUrl;
  const fetchMock = vi.fn();
  const calendarMock = vi.fn();

  beforeEach(() => {
    env.promotionSheetCsvUrl = 'https://sheet.example.com/export';
    fetchMock.mockReset();
    fetchMock.mockImplementation(
      async () => new Response(csv, { headers: { 'content-type': 'text/csv' } }),
    );
    calendarMock.mockReset();
    calendarMock.mockImplementation(async () => new Response(ics));
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      url.startsWith('https://calendar.google.com/') ? calendarMock(url) : fetchMock(url, init),
    );
  });
  afterEach(() => {
    env.promotionSheetCsvUrl = originalUrl;
    vi.unstubAllGlobals();
  });

  it('queues up to the daily limit on a weekday at 10 KST', async () => {
    const { service } = createService();
    await expect(service.scan(TUESDAY_10_KST)).resolves.toEqual({ queued: PROMOTION_DAILY_LIMIT });
  });

  it('only fills what is left of today and does not count addresses already mailed', async () => {
    const { service, enqueue } = createService(47, ['host0@example.com']);
    await expect(service.scan(TUESDAY_10_KST)).resolves.toEqual({ queued: 3 });
    expect(enqueue).toHaveBeenCalledTimes(4);
  });

  it.each([
    ['before 10', '2026-12-22T00:59:59Z'],
    ['after 10:59', '2026-12-22T02:00:00Z'],
    ['on Saturday', '2026-12-26T01:00:00Z'],
    ['on Sunday', '2026-12-27T01:00:00Z'],
  ])('sends nothing %s', async (_label, at) => {
    const { service, enqueue } = createService();
    await expect(service.scan(new Date(at))).resolves.toEqual({ queued: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it.each([
    ['a public holiday', '2026-12-25T01:00:00Z'],
    ['a substitute holiday', '2027-02-09T01:00:00Z'],
  ])('sends nothing on %s', async (_label, at) => {
    const { service, enqueue } = createService();
    await expect(service.scan(new Date(at))).resolves.toEqual({ queued: 0 });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('still sends on an observance that is not a day off', async () => {
    const { service } = createService();
    await expect(service.scan(new Date('2026-12-24T01:00:00Z'))).resolves.toEqual({
      queued: PROMOTION_DAILY_LIMIT,
    });
  });

  it.each([
    ['is unavailable', () => new Response('', { status: 503 }), 'not readable'],
    ['has an unknown format', () => new Response('<html>'), 'no holidays for 2026'],
  ])('fails instead of sending when the holiday calendar %s', async (_label, respond, message) => {
    calendarMock.mockImplementation(async () => respond());
    const { service, enqueue } = createService();
    await expect(service.scan(TUESDAY_10_KST)).rejects.toThrow(message);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('sends nothing once the limit is reached or without a sheet URL', async () => {
    const { service } = createService(PROMOTION_DAILY_LIMIT);
    await expect(service.scan(TUESDAY_10_KST)).resolves.toEqual({ queued: 0 });
    env.promotionSheetCsvUrl = '';
    await expect(createService().service.scan(TUESDAY_10_KST)).resolves.toEqual({ queued: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails instead of sending when the sheet returns a login page', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    );
    const { service, enqueue } = createService();
    await expect(service.scan(TUESDAY_10_KST)).rejects.toThrow('not readable');
    expect(enqueue).not.toHaveBeenCalled();
  });
});
