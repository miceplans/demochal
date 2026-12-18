import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { challenges } from '../../db/schema.js';
import { AdsService } from '../ads/ads.service.js';
import { BillingHistoryService } from '../billing/billing-history.service.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { ChallengesService } from '../challenges/challenges.service.js';
import { FilesService } from '../files/files.service.js';
import { BizInsightsService, type TrendRange } from './biz-insights.service.js';

@Injectable()
export class BizService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly businessesService: BusinessesService,
    private readonly challengesService: ChallengesService,
    private readonly filesService: FilesService,
    private readonly billingHistoryService: BillingHistoryService,
    private readonly adsService: AdsService,
    private readonly insightsService: BizInsightsService,
  ) {}

  async dashboard(userId: string, range: Partial<TrendRange> = {}) {
    const business = await this.businessesService.findByOwner(userId);
    if (!business) throw new ForbiddenException('기업 계정이 필요합니다.');

    // 대시보드는 실제 운영 중인 공고 기준이다: draft(미공개)·closed(종료) 공고는 제외하고
    // 최신 published 공고를 "최근 공고"와 통계 소스로 쓴다. ("내 공고" 목록은 별개 동작.)
    const [recentPosting] = await this.db
      .select()
      .from(challenges)
      .where(and(eq(challenges.businessId, business.id), eq(challenges.status, 'published')))
      .orderBy(desc(challenges.createdAt))
      .limit(1);

    // stats 소스는 GET /challenges/{id}/stats와 동일 (ChallengeStats 재사용).
    const stats = recentPosting
      ? await this.challengesService.getStatsForOwner(recentPosting.id, userId)
      : null;
    const history = await this.billingHistoryService.forBusiness(business.id, {});
    const adMetrics = await this.adsService.metricsForBusiness(business.id);
    const insights = await this.insightsService.forBusiness(business.id, new Date(), range);
    const activeAds = await this.adsService.listMine(business.id, 'active', {
      withinServingWindow: true,
    });
    return {
      recentPosting: recentPosting
        ? {
            ...recentPosting,
            posterUrl: await this.filesService.resolvePublicUrl(recentPosting.posterFileId),
            thumbnailUrl: await this.filesService.resolvePublicUrl(recentPosting.thumbnailFileId),
          }
        : null,
      // 광고 노출수(exposure)는 공고 조회수가 아니라 이 기업 광고 전체의 노출 집계다.
      stats: stats ? { ...stats, exposure: adMetrics.exposure } : null,
      adExposure: adMetrics.exposure,
      monthlyAdExposure: adMetrics.monthly,
      adDaily: adMetrics.daily,
      ...insights,
      payments: history.items.slice(0, 3),
      paymentTotal: history.total,
      activeAds: activeAds.map((ad) => {
        const totals = adMetrics.totalsByAd.get(ad.id);
        return { ...ad, impressions: totals?.impressions ?? 0, clicks: totals?.clicks ?? 0 };
      }),
    };
  }
}
