import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { and, asc, desc, eq, gt, gte, inArray, lt, lte, ne, or, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import {
  adEventCounters,
  adProducts,
  ads,
  businesses,
  challenges,
  files,
  orders,
} from '../../db/schema.js';
import type { AuthenticatedUser } from '../auth/jwt-auth.guard.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import {
  adPeriod,
  adPeriodEnd,
  adToday,
  SNS_PROMOTION_PRICE,
  BLOG_PROMOTION_PRICE,
} from './ad-period.js';
import { buildCardImageUrl, buildPublicFileUrl } from '../files/public-file-url.js';
import type { CreateAdDto } from './dto/create-ad.dto.js';
import type { AdminCreateAdDto } from '../admin/dto/admin-create-ad.dto.js';
import type { AdReportQueryDto } from './dto/ad-report-query.dto.js';
import type { UpdateAdContentDto } from './dto/update-ad-content.dto.js';
import type { UpdateAdDto } from './dto/update-ad.dto.js';
import type { RecordAdEventDto } from './dto/record-ad-event.dto.js';

// Unpaid ('preparing') reservations stop blocking a placement's dates this
// long after creation, so an abandoned checkout can't lock inventory forever.
const PREPARING_TTL_MS = 30 * 60 * 1000;

// Seeded once so the biz console has something to reserve until an admin
// product-management screen exists (tracked separately, out of scope here).
const DEFAULT_PRODUCTS = [
  {
    id: 'hero',
    name: '홈 히어로 배너',
    placement: 'hero',
    dailyPrice: 100_000,
    weeklyPrice: 600_000,
    monthlyPrice: 2_000_000,
    description: '홈 화면 최상단 히어로 배너 노출',
  },
  {
    id: 'gallery',
    name: '갤러리 노출',
    placement: 'gallery',
    dailyPrice: 50_000,
    weeklyPrice: 300_000,
    monthlyPrice: 1_000_000,
    description: '홈 화면 갤러리 영역 노출',
  },
  {
    id: 'team',
    name: '팀 모집 홍보',
    placement: 'team',
    dailyPrice: 30_000,
    weeklyPrice: 180_000,
    monthlyPrice: 600_000,
    description: '팀원 모집 영역 홍보',
  },
  {
    id: 'recommend',
    name: 'AI 추천 맨 앞 공모전',
    placement: 'recommend',
    dailyPrice: 50_000,
    weeklyPrice: 300_000,
    monthlyPrice: 1_000_000,
    description: '홈 AI 추천 목록 맨 앞에 선택한 공모전 노출',
  },
  {
    id: 'explore',
    name: '전체 챌린지 첫 줄 공모전',
    placement: 'explore',
    dailyPrice: 30_000,
    weeklyPrice: 180_000,
    monthlyPrice: 600_000,
    description: '전체 챌린지 목록 첫 줄 맨 오른쪽에 선택한 공모전 노출',
  },
];

// 이미지 배너가 아니라 공모전 카드를 노출하는 상품의 placement.
const RECOMMEND_PLACEMENT = 'recommend';
// 전체 챌린지 첫 줄 맨 오른쪽. 자리가 하나뿐이라 관리자 등록도 다른 광고와 기간이 겹칠 수 없다.
const EXPLORE_PLACEMENT = 'explore';
type ContestPlacement = typeof RECOMMEND_PLACEMENT | typeof EXPLORE_PLACEMENT;

function isContestPlacement(placement: string): placement is ContestPlacement {
  return placement === RECOMMEND_PLACEMENT || placement === EXPLORE_PLACEMENT;
}
type AdsTx = Parameters<Parameters<Database['transaction']>[0]>[0];

const SEOUL_TIME_ZONE = 'Asia/Seoul';
const EVENT_WINDOW_MS = 60_000;
const MAX_EVENTS_PER_WINDOW = 120;

@Injectable()
export class AdsService implements OnModuleInit {
  private readonly recentEventIds = new Map<string, number>();
  private readonly eventWindowStarts = new Map<string, { startedAt: number; count: number }>();

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly businessesService: BusinessesService,
  ) {}

  async onModuleInit() {
    // placement has a unique constraint, so concurrent boots racing this
    // insert converge on one row per placement instead of duplicating rows.
    await this.db.insert(adProducts).values(DEFAULT_PRODUCTS).onConflictDoNothing({
      target: adProducts.placement,
    });
  }

  // 이미 광고가 잡힌 노출 위치·기간은 다른 업체도 신청할 수 없으므로 reservedPeriods는 모든
  // 업체의 계약 기간을 담는다(관리자 직접 등록은 예외 — createByAdmin은 같은 기관만 검사).
  // 공개 응답이라 업체를 식별할 수 있는 값은 넣지 않는다.
  async listProducts() {
    const products = await this.db.select().from(adProducts);
    // 이미 끝난 기간은 새 신청과 겹칠 수 없으므로 내려주지 않는다.
    const reserving = await this.db
      .select()
      .from(ads)
      .where(and(this.reservingCondition(), gte(ads.endDate, adToday())));

    return products.map((product) => ({
      ...product,
      reservedPeriods: reserving
        .filter((ad) => ad.productId === product.id)
        .map((ad) => ({
          startDate: ad.startDate.toISOString(),
          endDate: ad.endDate.toISOString(),
        })),
    }));
  }

  async listMine(businessId: string, status?: string, opts?: { withinServingWindow?: boolean }) {
    if (!businessId) return [];
    const conditions = [eq(ads.businessId, businessId)];
    if (status) conditions.push(eq(ads.status, status));
    // 삭제(canceled)된 결제 대기 광고는 상태를 명시해 조회하지 않는 한 목록에서 숨긴다.
    else conditions.push(ne(ads.status, 'canceled'));
    if (opts?.withinServingWindow) {
      // listPublic과 동일한 노출 기간 조건이다(KST 날짜 기준). 계약이 만료된 'active'
      // 광고는 실제로 노출되지 않으므로 대시보드 진행중 광고 집계에서도 제외한다.
      const today = adToday();
      conditions.push(lte(ads.startDate, today), gte(ads.endDate, today));
    }
    const rows = await this.db
      .select()
      .from(ads)
      .where(and(...conditions))
      .orderBy(desc(ads.createdAt));
    return this.withImageUrls(rows);
  }

  async listPublic(placement: 'hero' | 'gallery') {
    // 광고 기간은 KST 날짜(자정 UTC로 저장)이므로 결제 확정과 같은 adToday 기준으로 비교한다.
    const today = adToday();
    const rows = await this.db
      .select({
        id: ads.id,
        title: ads.title,
        imageFileId: ads.imageFileId,
        landingUrl: ads.landingUrl,
        placement: adProducts.placement,
        startDate: ads.startDate,
        createdAt: ads.createdAt,
      })
      .from(ads)
      .innerJoin(adProducts, eq(ads.productId, adProducts.id))
      .where(
        and(
          eq(ads.status, 'active'),
          eq(adProducts.placement, placement),
          lte(ads.startDate, today),
          // 종료일 당일까지 노출한다.
          gte(ads.endDate, today),
        ),
      )
      .orderBy(asc(ads.startDate), asc(ads.createdAt));

    return (await this.withImageUrls(rows, true))
      .filter((ad): ad is typeof ad & { imageUrl: string } => ad.imageUrl !== null)
      .map(({ id, title, imageUrl, landingUrl, placement: adPlacement }) => ({
        id,
        title,
        imageUrl,
        landingUrl,
        placement: adPlacement as 'hero' | 'gallery',
      }));
  }

  /** 공모전 카드 자리에 게재 중인 광고와 공모전 id(시작일 순). 같은 공모전은 먼저 시작한 광고 하나만 쓴다. */
  async listActiveContestAds(
    placement: ContestPlacement,
  ): Promise<{ adId: string; challengeId: string }[]> {
    const today = adToday();
    const rows = await this.db
      .select({ adId: ads.id, challengeId: ads.challengeId })
      .from(ads)
      .innerJoin(adProducts, eq(ads.productId, adProducts.id))
      .where(
        and(
          eq(ads.status, 'active'),
          eq(adProducts.placement, placement),
          lte(ads.startDate, today),
          gte(ads.endDate, today),
        ),
      )
      .orderBy(asc(ads.startDate), asc(ads.createdAt));
    const seen = new Set<string>();
    return rows.flatMap(({ adId, challengeId }) => {
      if (!challengeId || seen.has(challengeId)) return [];
      seen.add(challengeId);
      return [{ adId, challengeId }];
    });
  }

  /**
   * 공모전 카드 상품이 노출할 공모전을 확인한다. 게시·공개 중이고 접수가 끝나지 않아야 노출되므로,
   * 접수 마감(KST 날짜)을 넘는 광고 기간은 받지 않는다. businessId를 주면 그 기관의 공모전만 허용한다.
   */
  private async advertisableChallenge(
    tx: AdsTx,
    challengeId: string | undefined,
    adEndDate: Date,
    businessId?: string,
  ) {
    if (!challengeId) throw new BadRequestException('노출할 공모전을 선택해 주세요.');
    const [challenge] = await tx
      .select({
        id: challenges.id,
        title: challenges.title,
        businessId: challenges.businessId,
        status: challenges.status,
        visibility: challenges.visibility,
        endDate: challenges.endDate,
      })
      .from(challenges)
      .where(eq(challenges.id, challengeId))
      .limit(1);
    if (!challenge) throw new NotFoundException('공모전을 찾을 수 없습니다.');
    if (businessId && challenge.businessId !== businessId) {
      throw new ForbiddenException('우리 기관이 등록한 공모전만 광고할 수 있습니다.');
    }
    if (
      challenge.status !== 'published' ||
      challenge.visibility !== 'public' ||
      challenge.endDate <= new Date()
    ) {
      throw new BadRequestException('접수 중인 공개 공모전만 광고할 수 있습니다.');
    }
    if (adEndDate > adToday(challenge.endDate)) {
      throw new BadRequestException('광고 종료일은 공모전 접수 마감일을 넘을 수 없습니다.');
    }
    return challenge;
  }

  // Promoted ad creatives live in the public bucket; resolve imageFileId to a
  // ready CloudFront URL here instead of making every caller (frontend, admin)
  // know the bucket/CDN layout. Batched to avoid one query per ad.
  private async withImageUrls<T extends { imageFileId: string | null }>(
    rows: T[],
    preferCardImage = false,
  ): Promise<(T & { imageUrl: string | null })[]> {
    const fileIds = [
      ...new Set(rows.map((row) => row.imageFileId).filter((id): id is string => !!id)),
    ];
    if (fileIds.length === 0) return rows.map((row) => ({ ...row, imageUrl: null }));
    const imageFiles = await this.db.select().from(files).where(inArray(files.id, fileIds));
    const urlById = new Map(
      imageFiles.map((file) => [
        file.id,
        (preferCardImage ? buildCardImageUrl(file) : null) ?? buildPublicFileUrl(file),
      ]),
    );
    return rows.map((row) => ({
      ...row,
      imageUrl: row.imageFileId ? (urlById.get(row.imageFileId) ?? null) : null,
    }));
  }

  async create(dto: CreateAdDto, businessId: string, userId: string) {
    if (!businessId) throw new UnauthorizedException('기업 인증이 필요합니다.');

    const created = await this.db.transaction(async (tx) => {
      // Lock the product row so a second concurrent create() for the same
      // placement waits here instead of racing this transaction's overlap
      // check.
      const [product] = await tx
        .select()
        .from(adProducts)
        .where(eq(adProducts.id, dto.productId))
        .for('update')
        .limit(1);
      if (!product) throw new NotFoundException('광고 상품을 찾을 수 없습니다.');

      const periodPrice = {
        day: product.dailyPrice,
        week: product.weeklyPrice,
        month: product.monthlyPrice,
      }[dto.period];
      // paidAmount 0은 관리자 무료 등록의 표식이므로(isAdminGranted) 가격이 없는 기간은 팔지 않는다.
      if (periodPrice <= 0) throw new BadRequestException('판매하지 않는 광고 기간입니다.');
      const snsPromotion = dto.snsPromotion ?? false;
      const blogPromotion = dto.blogPromotion ?? false;
      const paidAmount =
        periodPrice +
        (snsPromotion ? SNS_PROMOTION_PRICE : 0) +
        (blogPromotion ? BLOG_PROMOTION_PRICE : 0);
      if (dto.expectedPrice !== paidAmount) {
        throw new ConflictException({
          message: '조회하신 이후 광고 가격이 변경되었습니다. 다시 확인해 주세요.',
          currentPrice: paidAmount,
        });
      }

      // 오늘(KST) 이후의 올바른 기간만 허용한다 — 결제 확정(settleOrderPaid)이 이미
      // 지난 기간을 거절하므로, 생성 단계에서 같은 기준으로 막아 결제 후 환불을 방지한다.
      const { startDate, endDate } = adPeriod(
        dto.startDate,
        adPeriodEnd(dto.startDate, dto.period),
      );

      const reserving = await tx
        .select()
        .from(ads)
        .where(and(eq(ads.productId, dto.productId), this.reservingCondition()));
      const hasOverlap = reserving.some((ad) => ad.startDate <= endDate && ad.endDate >= startDate);
      if (hasOverlap) {
        throw new BadRequestException('선택한 날짜가 이미 예약된 기간과 겹칩니다.');
      }

      const isContestAd = isContestPlacement(product.placement);
      if (!isContestAd && dto.challengeId) {
        throw new BadRequestException('이 광고 상품에는 공모전을 지정할 수 없습니다.');
      }
      const challenge = isContestAd
        ? await this.advertisableChallenge(tx, dto.challengeId, endDate, businessId)
        : null;

      const [ad] = await tx
        .insert(ads)
        .values({
          businessId,
          productId: dto.productId,
          title: dto.title ?? challenge?.title ?? product.name,
          // 공모전 광고는 공모전 카드가 소재이고 공모전 상세로 이동한다.
          imageFileId: challenge ? null : dto.imageFileId,
          challengeId: challenge?.id ?? null,
          landingUrl: challenge ? null : dto.landingUrl,
          startDate,
          endDate,
          status: 'preparing',
          expiresAt: new Date(Date.now() + PREPARING_TTL_MS),
          paidAmount,
          snsPromotion,
          blogPromotion,
        })
        .returning();

      // Pending payment for this reservation; POST /payments/webhook/toss
      // settles it (OrdersService.markPaid flips the ad to active).
      const [order] = await tx
        .insert(orders)
        .values({ adId: ad!.id, userId, amount: paidAmount })
        .returning({ id: orders.id, amount: orders.amount });

      if (!order) throw new Error('Failed to create ad payment order');
      return { ad: ad!, order };
    });
    const [ad] = await this.withImageUrls([created.ad]);
    return {
      ...ad,
      order: {
        ...created.order,
        name: created.ad.title.trim().slice(0, 100) || '광고 신청',
      },
    };
  }

  /**
   * 관리자 광고 직접 등록 — 결제·주문(orders)을 만들지 않고 바로 active로 생성한다.
   * paidAmount=0 + 주문 없음이 관리자 등록 광고의 표식이다(isAdminGranted). 기업 등록 광고는
   * 단가가 1원 이상이라 항상 paidAmount>0이고 주문이 함께 생성된다.
   */
  async createByAdmin(dto: AdminCreateAdDto, adminUserId: string) {
    const created = await this.db.transaction(async (tx) => {
      // create()와 같은 상품 행 잠금으로 동시 등록의 기간 중복 검사를 직렬화한다.
      const [product] = await tx
        .select()
        .from(adProducts)
        .where(eq(adProducts.id, dto.productId))
        .for('update')
        .limit(1);
      if (!product) throw new NotFoundException('광고 상품을 찾을 수 없습니다.');

      const { startDate, endDate } = adPeriod(dto.startDate, dto.endDate);

      const isContestAd = isContestPlacement(product.placement);
      if (!isContestAd && dto.challengeId) {
        throw new BadRequestException('이 광고 상품에는 공모전을 지정할 수 없습니다.');
      }
      // 공모전 카드 상품은 공모전을 등록한 기관의 광고로, 그 밖에는 선택한 기관·이미지로 만든다.
      const challenge = isContestAd
        ? await this.advertisableChallenge(tx, dto.challengeId, endDate)
        : null;
      const businessId =
        challenge?.businessId ?? (await this.assertBannerCreative(tx, dto, adminUserId));

      const reserving = await tx
        .select()
        .from(ads)
        .where(
          and(
            eq(ads.productId, dto.productId),
            // 한 기관의 여러 공모전을 함께 노출할 수 있으므로 recommend는 같은 공모전끼리만 겹침을 막는다.
            // explore는 자리가 하나라 어떤 광고와도 겹칠 수 없다.
            product.placement === EXPLORE_PLACEMENT
              ? undefined
              : challenge
                ? eq(ads.challengeId, challenge.id)
                : eq(ads.businessId, businessId),
            this.reservingCondition(),
          ),
        );
      if (reserving.some((ad) => ad.startDate <= endDate && ad.endDate >= startDate)) {
        throw new BadRequestException(
          product.placement === EXPLORE_PLACEMENT
            ? '선택한 날짜가 이미 예약된 기간과 겹칩니다.'
            : `선택한 날짜가 이 ${challenge ? '공모전' : '기관'}의 기존 광고 기간과 겹칩니다.`,
        );
      }

      const [ad] = await tx
        .insert(ads)
        .values({
          businessId,
          productId: dto.productId,
          title: dto.title.trim(),
          imageFileId: challenge ? null : dto.imageFileId,
          challengeId: challenge?.id ?? null,
          landingUrl: challenge ? null : (dto.landingUrl ?? null),
          startDate,
          endDate,
          status: 'active',
          paidAmount: 0,
        })
        .returning();
      if (!ad) throw new Error('Failed to create admin ad');
      return ad;
    });
    const [withUrl] = await this.withImageUrls([created]);
    return withUrl;
  }

  /** 관리자 이미지 배너 광고의 기관·이미지를 확인하고 기관 id를 돌려준다. */
  private async assertBannerCreative(tx: AdsTx, dto: AdminCreateAdDto, adminUserId: string) {
    if (!dto.businessId) throw new BadRequestException('기관을 선택해 주세요.');
    if (!dto.imageFileId) throw new BadRequestException('광고 이미지를 업로드해 주세요.');
    const [business] = await tx
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.id, dto.businessId))
      .limit(1);
    if (!business) throw new NotFoundException('기관을 찾을 수 없습니다.');

    const [file] = await tx.select().from(files).where(eq(files.id, dto.imageFileId)).limit(1);
    if (
      !file ||
      file.uploaderUserId !== adminUserId ||
      file.bucket !== 'public' ||
      file.uploadStatus !== 'ready'
    ) {
      throw new BadRequestException('업로드가 완료된 이미지가 아닙니다.');
    }
    return dto.businessId;
  }

  async findById(id: string) {
    const [ad] = await this.db.select().from(ads).where(eq(ads.id, id)).limit(1);
    if (!ad) throw new NotFoundException('광고를 찾을 수 없습니다.');
    return ad;
  }

  // 결제 → 이미지 업로드 → 광고명 순서: 결제(주문 paid)가 확정된 광고만 내용을 채울 수 있다.
  // 이미지가 없는 광고는 listPublic에서 노출되지 않으므로 내용 등록 전에는 게시되지 않는다.
  async updateContent(id: string, dto: UpdateAdContentDto, user: AuthenticatedUser) {
    const ad = await this.findById(id);
    const business = await this.businessesService.findByOwner(user.id);
    if (!business || business.id !== ad.businessId) {
      throw new ForbiddenException('해당 기업만 광고를 변경할 수 있습니다.');
    }
    if (ad.challengeId) {
      throw new BadRequestException('공모전 광고에는 이미지를 등록할 수 없습니다.');
    }
    // 이미 등록된 이미지를 그대로 두고 광고명·링크만 바꾸는 경우는 업로더를 다시 확인하지 않는다
    // (관리자가 등록한 광고는 이미지 업로더가 소유 기업이 아니다).
    if (dto.imageFileId !== ad.imageFileId) {
      const [file] = await this.db
        .select()
        .from(files)
        .where(eq(files.id, dto.imageFileId))
        .limit(1);
      if (
        !file ||
        file.uploaderUserId !== user.id ||
        file.bucket !== 'public' ||
        file.uploadStatus !== 'ready'
      ) {
        throw new BadRequestException('업로드가 완료된 이미지가 아닙니다.');
      }
    }
    const updated = await this.db.transaction(async (tx) => {
      // cancelOrder가 같은 주문 행을 잠그고 광고를 ended로 바꾼다. 잠금 후 결제·광고 상태를
      // 다시 확인해, 환불·취소와 동시에 실행돼도 취소된 광고에 내용이 기록되지 않게 한다.
      const orderRows = await tx.select().from(orders).where(eq(orders.adId, id)).for('update');
      const [current] = await tx.select().from(ads).where(eq(ads.id, id)).limit(1);
      if (!current) throw new NotFoundException('광고를 찾을 수 없습니다.');
      const settled =
        orderRows.some((order) => order.status === 'paid') || isAdminGranted(current, orderRows);
      if (!settled || current.status === 'preparing') {
        throw new BadRequestException(
          '결제가 완료된 광고만 이미지와 광고명을 등록할 수 있습니다. 먼저 결제를 완료해 주세요.',
        );
      }
      if (current.status === 'ended' || current.endDate < adToday()) {
        throw new BadRequestException('계약 기간이 끝난 광고는 변경할 수 없습니다.');
      }
      const [row] = await tx
        .update(ads)
        .set({
          title: dto.title.trim(),
          imageFileId: dto.imageFileId,
          landingUrl: dto.landingUrl ?? null,
        })
        .where(eq(ads.id, id))
        .returning();
      return row;
    });
    const [withUrl] = await this.withImageUrls([updated!]);
    return withUrl;
  }

  async updateStatus(id: string, dto: UpdateAdDto, user: AuthenticatedUser) {
    const ad = await this.findById(id);
    const business = await this.businessesService.findByOwner(user.id);
    // 관리자 중단은 전용 엔드포인트(POST /admin/ads/:id/pause)가 담당한다.
    if (!business || business.id !== ad.businessId) {
      throw new ForbiddenException('해당 기업만 광고를 변경할 수 있습니다.');
    }
    // 결제 전 preparing 광고를 직접 active로 바꾸는 건 불가 — 활성화는 결제
    // 웹훅(OrdersService.markPaid)이 담당한다.
    if (dto.status === 'active' && ad.status === 'preparing') {
      throw new BadRequestException(
        '결제 전 광고는 직접 활성화할 수 없습니다. 먼저 결제를 완료해 주세요.',
      );
    }
    if (dto.status === 'paused' && ad.status !== 'active') {
      throw new BadRequestException('진행 중인 광고만 일시정지할 수 있습니다.');
    }
    if (dto.status === 'active') {
      if (ad.status === 'paused' && ad.pausedBy === 'admin') {
        throw new ForbiddenException('관리자가 중단한 광고는 직접 재개할 수 없습니다.');
      }
      if (ad.status !== 'paused' && ad.status !== 'active') {
        throw new BadRequestException('일시정지된 광고만 재개할 수 있습니다.');
      }
      if (ad.endDate < adToday()) {
        throw new BadRequestException('계약 기간이 끝난 광고는 재개할 수 없습니다.');
      }
      return this.db.transaction(async (tx) => {
        // markCancelled locks this same order row. This makes cancellation and
        // reactivation serialize, so a refunded order cannot resume serving.
        const orderRows = await tx.select().from(orders).where(eq(orders.adId, id)).for('update');
        const [order] = orderRows;
        // 관리자 직접 등록 광고는 주문이 없으므로 결제 확인 대신 그 표식으로 재개를 허용한다.
        if (!isAdminGranted(ad, orderRows) && (!order || order.status !== 'paid')) {
          throw new BadRequestException('결제가 완료된 광고만 활성화할 수 있습니다.');
        }
        const [updated] = await tx
          .update(ads)
          .set({ status: dto.status, pausedBy: null })
          .where(eq(ads.id, id))
          .returning();
        return updated;
      });
    }
    const [updated] = await this.db
      .update(ads)
      .set(
        dto.status === 'paused'
          ? { status: dto.status, pausedBy: 'owner' }
          : { status: dto.status },
      )
      .where(eq(ads.id, id))
      .returning();
    return updated;
  }

  /**
   * 결제 대기(preparing) 광고 삭제. 주문·결제 이력을 보존하려고 행을 지우지 않고
   * 광고를 canceled, 미결제 주문을 canceled로 전이한다. 이후 늦게 도착한 결제는
   * settleOrderPaid가 거절해 자동 환불로 이어진다(광고가 preparing이 아니므로).
   */
  async deletePending(id: string, user: AuthenticatedUser) {
    const ad = await this.findById(id);
    const business = await this.businessesService.findByOwner(user.id);
    if (!business || business.id !== ad.businessId) {
      throw new ForbiddenException('해당 기업만 광고를 삭제할 수 있습니다.');
    }
    await this.db.transaction(async (tx) => {
      // settleOrderPaid와 같은 순서(주문 → 광고)로 잠가 결제 확정과 직렬화한다.
      const [order] = await tx.select().from(orders).where(eq(orders.adId, id)).for('update');
      if (order && order.status !== 'pending') {
        throw new BadRequestException('결제 대기 중인 광고만 삭제할 수 있습니다.');
      }
      const [locked] = await tx.select().from(ads).where(eq(ads.id, id)).for('update');
      if (!locked || locked.status !== 'preparing') {
        throw new BadRequestException('결제 대기 중인 광고만 삭제할 수 있습니다.');
      }
      if (order) await tx.update(orders).set({ status: 'canceled' }).where(eq(orders.id, order.id));
      await tx.update(ads).set({ status: 'canceled' }).where(eq(ads.id, id));
    });
    return { id };
  }

  async report(id: string, query: AdReportQueryDto, user: AuthenticatedUser) {
    const ad = await this.findById(id);
    const business = await this.businessesService.findByOwner(user.id);
    if (user.role !== 'admin' && (!business || business.id !== ad.businessId)) {
      throw new ForbiddenException('해당 기업만 리포트를 조회할 수 있습니다.');
    }

    const end = query.to ?? seoulDateString(new Date());
    let start = query.from ?? addDateString(end, -6);
    // 기간 상한 31일: 그 이상 요청되면 시작일을 당겨 맞춘다.
    if (diffDays(start, end) > 30) start = addDateString(end, -30);
    if (start > end) start = end;

    return this.buildReport(id, start, end);
  }

  async getReportForAdmin(id: string) {
    const ad = await this.findById(id);
    const rawStart = seoulDateString(ad.startDate);
    const end = seoulDateString(new Date(Math.min(ad.endDate.getTime(), Date.now())));
    // 관리자 리포트도 공개 리포트와 동일하게 최대 31일만 계산한다.
    const start =
      rawStart > end
        ? end
        : rawStart > addDateString(end, -30)
          ? rawStart
          : addDateString(end, -30);
    return this.buildReport(id, start, end);
  }

  async recordEvent(id: string, type: 'impressions' | 'clicks', dto: RecordAdEventDto) {
    const [ad] = await this.db
      .select({ id: ads.id, status: ads.status })
      .from(ads)
      .where(eq(ads.id, id))
      .limit(1);
    if (!ad || ad.status !== 'active') return { recorded: false };

    const now = Date.now();
    this.pruneRecentEventIds(now);
    if (dto.eventId) {
      const key = `${id}:${type}:${dto.eventId}`;
      if (this.recentEventIds.has(key)) return { recorded: false };
      this.recentEventIds.set(key, now + EVENT_WINDOW_MS);
    }
    const rateKey = `${id}:${type}`;
    const window = this.eventWindowStarts.get(rateKey);
    if (!window || now - window.startedAt >= EVENT_WINDOW_MS) {
      this.eventWindowStarts.set(rateKey, { startedAt: now, count: 1 });
    } else if (window.count >= MAX_EVENTS_PER_WINDOW) {
      return { recorded: false };
    } else {
      window.count += 1;
    }

    const bucketStart = hourBucket(new Date());
    const increment = type === 'impressions' ? { impressions: 1 } : { clicks: 1 };
    await this.db
      .insert(adEventCounters)
      .values({ adId: id, bucketStart, ...increment })
      .onConflictDoUpdate({
        target: [adEventCounters.adId, adEventCounters.bucketStart],
        set:
          type === 'impressions'
            ? { impressions: sql`${adEventCounters.impressions} + 1` }
            : { clicks: sql`${adEventCounters.clicks} + 1` },
      });
    return { recorded: true };
  }

  /**
   * 기업 대시보드용 광고 지표(Asia/Seoul 기준).
   * - monthly: 첫 이벤트가 있는 달부터 이번 달까지 빈 달을 0으로 채운 월별 노출수
   * - daily: 최근 14일 일별 노출·클릭·클릭률
   * - exposure: 누적 노출수 + 최근 7일 vs 직전 7일 증감(직전 7일이 0이면 null = 비교값 없음)
   * - totalsByAd: 광고별 누적 노출·클릭 (진행중인 광고 표)
   */
  async metricsForBusiness(businessId: string, now = new Date()) {
    const result = await this.db
      .select({
        adId: adEventCounters.adId,
        bucketStart: adEventCounters.bucketStart,
        impressions: adEventCounters.impressions,
        clicks: adEventCounters.clicks,
      })
      .from(adEventCounters)
      .innerJoin(ads, eq(adEventCounters.adId, ads.id))
      .where(eq(ads.businessId, businessId));
    const rows = Array.isArray(result) ? result : [];
    const today = seoulDateString(now);
    const dailyStart = addDateString(today, -13);
    const weekStart = addDateString(today, -6);
    const prevWeekStart = addDateString(today, -13);
    const byMonth = new Map<string, number>();
    const byDay = new Map<string, Metric>();
    const totalsByAd = new Map<string, Metric>();
    let total = 0;
    let thisWeek = 0;
    let lastWeek = 0;
    for (const row of rows) {
      const date = seoulDateString(row.bucketStart);
      const month = date.slice(0, 7);
      byMonth.set(month, (byMonth.get(month) ?? 0) + row.impressions);
      if (date >= dailyStart) addMetric(byDay, date, row);
      addMetric(totalsByAd, row.adId, row);
      total += row.impressions;
      if (date >= weekStart) thisWeek += row.impressions;
      else if (date >= prevWeekStart) lastWeek += row.impressions;
    }
    const months = [...byMonth.keys()].sort();
    const monthly: { label: string; value: number }[] = [];
    for (let month = months[0]; month && month <= today.slice(0, 7); month = nextMonthKey(month)) {
      monthly.push({ label: `${Number(month.slice(5))}월`, value: byMonth.get(month) ?? 0 });
    }
    return {
      monthly,
      daily: enumerateDateStrings(dailyStart, today).map((date) => ({
        date,
        ...withCtr(byDay.get(date) ?? emptyMetric()),
      })),
      exposure: { value: total, deltaPercent: weekOverWeek(thisWeek, lastWeek) },
      totalsByAd,
    };
  }

  private async buildReport(id: string, start: string, end: string) {
    // 집계 시간대는 서비스 사업 기준인 Asia/Seoul이며, DB에는 UTC timestamp 버킷을 저장한다.
    const result = await this.db
      .select({
        bucketStart: adEventCounters.bucketStart,
        impressions: adEventCounters.impressions,
        clicks: adEventCounters.clicks,
      })
      .from(adEventCounters)
      .where(
        and(
          eq(adEventCounters.adId, id),
          gte(adEventCounters.bucketStart, seoulDate(start)),
          lt(adEventCounters.bucketStart, seoulDate(addDateString(end, 1))),
        ),
      );
    const rows = Array.isArray(result) ? result : [];
    const dailyMap = new Map<string, Metric>();
    const hourlyMap = new Map<number, Metric>();
    const monthlyMap = new Map<string, number>();
    for (const row of rows) {
      const date = seoulDateString(row.bucketStart);
      addMetric(dailyMap, date, row);
      const hour = seoulHour(row.bucketStart);
      addMetric(hourlyMap, hour, row);
      const month = date.slice(0, 7);
      monthlyMap.set(month, (monthlyMap.get(month) ?? 0) + row.clicks);
    }
    const daily = enumerateDateStrings(start, end).map((date) => ({
      date,
      ...withCtr(dailyMap.get(date) ?? emptyMetric()),
    }));
    const hourly = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${hour}시~${hour + 1}시`,
      ...metricRow(hourlyMap.get(hour)),
    }));
    const totals = daily.reduce((sum, row) => addMetric(sum, row), emptyMetric());
    return {
      totals: withCtr(totals),
      daily,
      hourly,
      monthlyClicks: [...monthlyMap.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([month, value]) => ({ label: `${Number(month.slice(5))}월`, value })),
    };
  }

  private pruneRecentEventIds(now: number) {
    for (const [key, expiresAt] of this.recentEventIds) {
      if (expiresAt <= now) this.recentEventIds.delete(key);
    }
  }

  // Rows that currently occupy a placement's calendar: paid ads (active, or paused
  // — a paused ad can be resumed, so it keeps holding its dates), plus preparing
  // ads whose payment window hasn't expired yet.
  private reservingCondition() {
    return or(
      inArray(ads.status, ['active', 'paused']),
      and(eq(ads.status, 'preparing'), gt(ads.expiresAt, new Date())),
    );
  }
}

/** 관리자 직접 등록(결제 없음) 광고인지 — createByAdmin 참고. */
function isAdminGranted(ad: { paidAmount?: number | null }, orderRows: unknown[]) {
  return ad.paidAmount === 0 && orderRows.length === 0;
}

function parseDate(value: string) {
  return new Date(`${value}T00:00:00+09:00`);
}

function seoulDate(value: string | Date) {
  return typeof value === 'string' ? parseDate(value) : value;
}

function addDateString(date: string, days: number) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

function diffDays(start: string, end: string) {
  return Math.round(
    (new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime()) /
      86_400_000,
  );
}

/** Inclusive [start..end] as YYYY-MM-DD strings. */
function enumerateDateStrings(start: string, end: string) {
  const dates: string[] = [];
  for (let day = start; day <= end; day = addDateString(day, 1)) {
    dates.push(day);
  }
  return dates;
}

type Metric = { impressions: number; clicks: number };

function emptyMetric(): Metric {
  return { impressions: 0, clicks: 0 };
}

function addMetric(target: Map<unknown, Metric>, key: unknown, value: Metric): void;
function addMetric(target: Metric, value: Metric): Metric;
function addMetric(target: Map<unknown, Metric> | Metric, key: unknown, value?: Metric) {
  if (target instanceof Map) {
    const current = target.get(key) ?? emptyMetric();
    target.set(key, {
      impressions: current.impressions + value!.impressions,
      clicks: current.clicks + value!.clicks,
    });
    return;
  }
  return {
    impressions: target.impressions + (key as Metric).impressions,
    clicks: target.clicks + (key as Metric).clicks,
  };
}

function withCtr(metric: Metric) {
  return {
    ...metric,
    ctr: metric.impressions ? Number(((metric.clicks / metric.impressions) * 100).toFixed(2)) : 0,
  };
}

function metricRow(metric?: Metric) {
  return withCtr(metric ?? emptyMetric());
}

function seoulDateString(value: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SEOUL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

function nextMonthKey(month: string) {
  const [year = 0, m = 1] = month.split('-').map(Number);
  return m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, '0')}`;
}

/** 최근 7일 vs 직전 7일 증감률(%). 직전 값이 0이면 비교할 수 없으므로 null(화면에서 '신규'). */
export function weekOverWeek(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function seoulHour(value: Date) {
  return Number(
    new Intl.DateTimeFormat('en-US', { timeZone: SEOUL_TIME_ZONE, hour: '2-digit', hour12: false })
      .format(value)
      .replace(/^24$/, '0'),
  );
}

function hourBucket(value: Date) {
  const bucket = new Date(value);
  bucket.setUTCMinutes(0, 0, 0);
  return bucket;
}
