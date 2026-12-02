import { describe, expect, it, vi } from 'vitest';
import { createDbStub } from '../admin/admin.test-helpers.js';
import {
  BUSINESS_METRIC_NAMES,
  BusinessMetricsService,
  toMetricData,
  type BusinessMetrics,
} from './business-metrics.service.js';

const sendMock = vi.hoisted(() => vi.fn());
vi.mock('@aws-sdk/client-cloudwatch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@aws-sdk/client-cloudwatch')>();
  return {
    ...actual,
    CloudWatchClient: vi.fn(function () {
      return { send: sendMock };
    }),
  };
});

const now = new Date('2026-12-02T00:00:00Z');

function stubDb() {
  return createDbStub({
    select: [
      [{ total: 120, members: 100, business: 20, suspended: 2, withdrawn: 5, signups: 7 }],
      [{ count: 18 }],
      [{ count: 4 }],
      [{ total: 300, recent: 12 }],
      [{ net: 450_000 }],
    ],
  });
}

describe('BusinessMetricsService', () => {
  it('maps DB aggregates onto every metric name', async () => {
    const { db } = stubDb();
    const metrics = await new BusinessMetricsService(db).collect(now);
    expect(metrics).toEqual({
      UsersTotal: 120,
      MemberUsers: 100,
      BusinessUsers: 20,
      SuspendedUsers: 2,
      WithdrawnUsers: 5,
      SignupsLast24h: 7,
      VerifiedBusinesses: 18,
      PublishedChallenges: 4,
      ApplicationsTotal: 300,
      ApplicationsLast24h: 12,
      RevenueLast24h: 450_000,
    });
    expect(Object.keys(metrics).sort()).toEqual([...BUSINESS_METRIC_NAMES].sort());
  });

  it('falls back to zero when a query returns no row', async () => {
    const { db } = createDbStub({ select: [[], [], [], [], []] });
    const metrics = await new BusinessMetricsService(db).collect(now);
    expect(Object.values(metrics).every((value) => value === 0)).toBe(true);
  });

  it('publishes all metrics in one PutMetricData call to the namespace', async () => {
    sendMock.mockReset().mockResolvedValue({});
    const { db } = stubDb();
    const published = await new BusinessMetricsService(db).publish('Semochall/test', now);
    expect(published).toBe(BUSINESS_METRIC_NAMES.length);
    expect(sendMock).toHaveBeenCalledTimes(1);
    const input = sendMock.mock.calls[0]![0].input;
    expect(input.Namespace).toBe('Semochall/test');
    expect(input.MetricData).toHaveLength(BUSINESS_METRIC_NAMES.length);
  });
});

describe('toMetricData', () => {
  it('uses Count for counters and None for KRW revenue, stamped with the scan time', () => {
    const metrics = Object.fromEntries(
      BUSINESS_METRIC_NAMES.map((name, index) => [name, index]),
    ) as BusinessMetrics;
    const data = toMetricData(metrics, now);
    expect(data.find((d) => d.MetricName === 'UsersTotal')).toEqual({
      MetricName: 'UsersTotal',
      Value: 0,
      Unit: 'Count',
      Timestamp: now,
    });
    expect(data.find((d) => d.MetricName === 'RevenueLast24h')?.Unit).toBe('None');
  });
});
