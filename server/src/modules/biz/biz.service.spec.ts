import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import { BizService } from './biz.service.js';

/** select().from().where().orderBy().limit() chain for the recent-challenge lookup. */
function createDbStub(recentChallenge?: Record<string, unknown>) {
  const limit = vi.fn().mockResolvedValue(recentChallenge ? [recentChallenge] : []);
  const where = vi.fn((_condition: unknown) => ({ orderBy: vi.fn(() => ({ limit })) }));
  const db: any = {
    select: vi.fn(() => ({ from: vi.fn(() => ({ where })) })),
  };
  return { db, limit, where };
}

function createDeps(overrides: {
  business?: { id: string } | undefined;
  stats?: unknown;
  history?: { items: unknown[]; total: number };
  activeAds?: unknown[];
  monthlyAdExposure?: { label: string; value: number }[];
  adExposure?: { value: number; deltaPercent: number | null };
  adTotals?: Map<string, { impressions: number; clicks: number }>;
  insights?: Record<string, unknown>;
  posterUrl?: string | null;
  thumbnailUrl?: string | null;
}) {
  return {
    businessesService: { findByOwner: vi.fn().mockResolvedValue(overrides.business) },
    challengesService: { getStatsForOwner: vi.fn().mockResolvedValue(overrides.stats) },
    filesService: {
      resolvePublicUrl: vi.fn().mockResolvedValue(overrides.posterUrl ?? null),
      resolveThumbnailUrl: vi.fn().mockResolvedValue(overrides.thumbnailUrl ?? null),
    },
    billingHistoryService: {
      forBusiness: vi.fn().mockResolvedValue(overrides.history ?? { items: [], total: 0 }),
    },
    adsService: {
      listMine: vi.fn().mockResolvedValue(overrides.activeAds ?? []),
      metricsForBusiness: vi.fn().mockResolvedValue({
        monthly: overrides.monthlyAdExposure ?? [],
        daily: [],
        exposure: overrides.adExposure ?? { value: 0, deltaPercent: 0 },
        totalsByAd: overrides.adTotals ?? new Map(),
      }),
    },
    insightsService: { forBusiness: vi.fn().mockResolvedValue(overrides.insights ?? {}) },
  };
}

const OWNER = { id: 'user-1', email: 'biz@x.com', name: 'Biz', role: 'business' };

describe('BizService', () => {
  it('returns null stats when the business has no postings yet', async () => {
    const { db } = createDbStub();
    const deps = createDeps({ business: { id: 'biz-1' } });
    const service = new BizService(
      db,
      deps.businessesService as any,
      deps.challengesService as any,
      deps.filesService as any,
      deps.billingHistoryService as any,
      deps.adsService as any,
      deps.insightsService as any,
    );

    const dashboard = await service.dashboard(OWNER.id);

    expect(dashboard.recentPosting).toBeNull();
    expect(deps.filesService.resolvePublicUrl).not.toHaveBeenCalled();
    expect(dashboard.stats).toBeNull();
    expect(deps.challengesService.getStatsForOwner).not.toHaveBeenCalled();
    expect(dashboard.monthlyAdExposure).toEqual([]);
    expect(dashboard.payments).toEqual([]);
    expect(dashboard.paymentTotal).toBe(0);
    expect(dashboard.activeAds).toEqual([]);
  });

  it.each([null, 'not-ready-file'])(
    'returns null posterUrl for missing or unavailable poster %s',
    async (posterFileId) => {
      const { db } = createDbStub({ id: 'ch-1', posterFileId });
      const deps = createDeps({ business: { id: 'biz-1' } });
      const service = new BizService(
        db,
        deps.businessesService as any,
        deps.challengesService as any,
        deps.filesService as any,
        deps.billingHistoryService as any,
        deps.adsService as any,
        deps.insightsService as any,
      );

      expect((await service.dashboard(OWNER.id)).recentPosting?.posterUrl).toBeNull();
      expect(deps.filesService.resolvePublicUrl).toHaveBeenCalledWith(posterFileId);
    },
  );

  it('builds the dashboard from the latest challenge, history, and active ads', async () => {
    const recent = { id: 'ch-1', title: '신규 공고', posterFileId: 'poster-1' };
    const { db } = createDbStub(recent);
    const stats = { clicks: { value: 42, deltaPercent: 0 } };
    const historyItems = [
      { id: 'p1', amount: -10 },
      { id: 'p2', amount: -20 },
      { id: 'p3', amount: -30 },
      { id: 'p4', amount: -40 },
    ];
    const activeAds = [
      { id: 'ad-1', status: 'active' },
      { id: 'ad-2', status: 'active' },
    ];
    const insights = { kpis: { activePostings: 2 }, topPostings: [] };
    const deps = createDeps({
      business: { id: 'biz-1' },
      stats,
      history: { items: historyItems, total: -100 },
      activeAds,
      monthlyAdExposure: [{ label: '9월', value: 42 }],
      adExposure: { value: 118, deltaPercent: null },
      adTotals: new Map([['ad-1', { impressions: 118, clicks: 3 }]]),
      insights,
      posterUrl: 'https://cdn.example.com/uploads/poster-1.webp',
      thumbnailUrl: 'https://cdn.example.com/uploads/poster-1.card.webp',
    });
    const service = new BizService(
      db,
      deps.businessesService as any,
      deps.challengesService as any,
      deps.filesService as any,
      deps.billingHistoryService as any,
      deps.adsService as any,
      deps.insightsService as any,
    );

    const dashboard = await service.dashboard(OWNER.id);

    expect(dashboard.recentPosting).toEqual({
      ...recent,
      posterUrl: 'https://cdn.example.com/uploads/poster-1.webp',
      thumbnailUrl: 'https://cdn.example.com/uploads/poster-1.card.webp',
    });
    expect(deps.filesService.resolvePublicUrl).toHaveBeenCalledWith('poster-1');
    expect(deps.challengesService.getStatsForOwner).toHaveBeenCalledWith('ch-1', OWNER.id);
    // 광고 노출수는 공고 조회수(clicks)가 아니라 광고 노출 집계로 채운다.
    expect(dashboard.stats).toEqual({ ...stats, exposure: { value: 118, deltaPercent: null } });
    expect(dashboard.adExposure).toEqual({ value: 118, deltaPercent: null });
    expect(deps.billingHistoryService.forBusiness).toHaveBeenCalledWith('biz-1', {});
    expect(deps.adsService.metricsForBusiness).toHaveBeenCalledWith('biz-1');
    expect(deps.insightsService.forBusiness).toHaveBeenCalledWith('biz-1', expect.any(Date), {});
    expect(dashboard).toMatchObject(insights);
    expect(dashboard.monthlyAdExposure).toEqual([{ label: '9월', value: 42 }]);
    // Only the top 3 history items, but the total covers all of them.
    expect(dashboard.payments).toHaveLength(3);
    expect(dashboard.paymentTotal).toBe(-100);
    expect(deps.adsService.listMine).toHaveBeenCalledWith('biz-1', 'active', {
      withinServingWindow: true,
    });
    expect(dashboard.activeAds).toEqual([
      { id: 'ad-1', status: 'active', impressions: 118, clicks: 3 },
      { id: 'ad-2', status: 'active', impressions: 0, clicks: 0 },
    ]);
  });

  it('uses owner-scoped stats when the latest posting is a draft', async () => {
    const recent = { id: 'draft-1', status: 'draft' };
    const { db } = createDbStub(recent);
    const deps = createDeps({ business: { id: 'biz-1' }, stats: { clicks: { value: 0 } } });
    const service = new BizService(
      db,
      deps.businessesService as any,
      deps.challengesService as any,
      deps.filesService as any,
      deps.billingHistoryService as any,
      deps.adsService as any,
      deps.insightsService as any,
    );

    await expect(service.dashboard(OWNER.id)).resolves.toMatchObject({ recentPosting: recent });
    expect(deps.challengesService.getStatsForOwner).toHaveBeenCalledWith('draft-1', OWNER.id);
  });

  it('rejects users without a business', async () => {
    const { db } = createDbStub();
    const deps = createDeps({ business: undefined });
    const service = new BizService(
      db,
      deps.businessesService as any,
      deps.challengesService as any,
      deps.filesService as any,
      deps.billingHistoryService as any,
      deps.adsService as any,
      deps.insightsService as any,
    );

    await expect(service.dashboard(OWNER.id)).rejects.toThrow('기업 계정이 필요합니다');
  });

  it('selects the recent posting among published challenges only (no draft/closed)', async () => {
    const { db, where } = createDbStub({ id: 'ch-pub' });
    const deps = createDeps({ business: { id: 'biz-1' } });
    const service = new BizService(
      db,
      deps.businessesService as any,
      deps.challengesService as any,
      deps.filesService as any,
      deps.billingHistoryService as any,
      deps.adsService as any,
      deps.insightsService as any,
    );

    await service.dashboard(OWNER.id);

    const { sql, params } = new PgDialect().sqlToQuery(where.mock.calls[0]![0] as any);
    expect(sql).toContain('"business_id"');
    expect(sql).toContain('"status"');
    expect(params).toEqual(['biz-1', 'published']);
    expect(deps.challengesService.getStatsForOwner).toHaveBeenCalledWith('ch-pub', OWNER.id);
  });

  it('returns null recentPosting/stats when there is no published challenge (draft/closed only)', async () => {
    // DB filter excludes non-published rows, so a business with only draft/closed gets none.
    const { db } = createDbStub();
    const deps = createDeps({ business: { id: 'biz-1' } });
    const service = new BizService(
      db,
      deps.businessesService as any,
      deps.challengesService as any,
      deps.filesService as any,
      deps.billingHistoryService as any,
      deps.adsService as any,
      deps.insightsService as any,
    );

    const dashboard = await service.dashboard(OWNER.id);

    expect(dashboard.recentPosting).toBeNull();
    expect(dashboard.stats).toBeNull();
    expect(deps.challengesService.getStatsForOwner).not.toHaveBeenCalled();
  });

  it('selects the recent posting among published challenges only (no draft/closed)', async () => {
    const { db, where } = createDbStub({ id: 'ch-pub' });
    const deps = createDeps({ business: { id: 'biz-1' } });
    const service = new BizService(
      db,
      deps.businessesService as any,
      deps.challengesService as any,
      deps.filesService as any,
      deps.billingHistoryService as any,
      deps.adsService as any,
      deps.insightsService as any,
    );

    await service.dashboard(OWNER.id);

    const { sql, params } = new PgDialect().sqlToQuery(where.mock.calls[0]![0] as any);
    expect(sql).toContain('"business_id"');
    expect(sql).toContain('"status"');
    expect(params).toEqual(['biz-1', 'published']);
    expect(deps.challengesService.getStatsForOwner).toHaveBeenCalledWith('ch-pub', OWNER.id);
  });

  it('returns null recentPosting/stats when there is no published challenge (draft/closed only)', async () => {
    // DB filter excludes non-published rows, so a business with only draft/closed gets none.
    const { db } = createDbStub();
    const deps = createDeps({ business: { id: 'biz-1' } });
    const service = new BizService(
      db,
      deps.businessesService as any,
      deps.challengesService as any,
      deps.filesService as any,
      deps.billingHistoryService as any,
      deps.adsService as any,
      deps.insightsService as any,
    );

    const dashboard = await service.dashboard(OWNER.id);

    expect(dashboard.recentPosting).toBeNull();
    expect(dashboard.stats).toBeNull();
    expect(deps.challengesService.getStatsForOwner).not.toHaveBeenCalled();
  });
});
