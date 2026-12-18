import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { applications, businesses, challengeViews, challenges, users } from '../../db/schema.js';
import { effectiveApplicationCondition } from '../applications/effective-application.js';
import { AdminAlertsService } from '../admin/admin-alerts.service.js';
import type { RegisterBusinessDto } from './dto/register-business.dto.js';
import type { UpdateBusinessDto } from './dto/update-business.dto.js';
import { verificationStatusPresentation } from './business-status.js';
import type { AuthenticatedUser } from '../auth/jwt-auth.guard.js';
import { FilesService } from '../files/files.service.js';
import { NtsClient } from '../verifications/clients/nts.client.js';
import { BUSINESS_TERMS_KEYS } from '../users/terms-agreements.js';

const LIST_MAX_LIMIT = 100;
const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
// 공개 프로필 하단 "이 기관의 챌린지" — 최근 것부터 이 개수만큼 낸다.
const PUBLIC_CHALLENGES_MAX = 50;
// 공개 챌린지 목록 기준과 동일하게 draft·비공개 챌린지는 제외한다(challenges.service의 공개 목록과 동일한 정책).
const PUBLIC_CHALLENGE_STATUSES = ['published', 'closed'];

@Injectable()
export class BusinessesService {
  private readonly logger = new Logger(BusinessesService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly adminAlerts: AdminAlertsService,
    private readonly filesService: FilesService,
    private readonly ntsClient: NtsClient,
  ) {}

  async register(dto: RegisterBusinessDto, ownerUserId: string) {
    // One business per owner — findByOwner and the biz console assume it.
    if (await this.findByOwner(ownerUserId)) {
      throw new ConflictException('이미 등록된 기업 정보가 있습니다.');
    }
    // 가입 시에는 기관 정보만 받는다 — 국세청 조회 없이 형식만 확인한다.
    if (
      dto.type === '기업' &&
      (!dto.registrationNumber || !/^\d{10}$/.test(dto.registrationNumber))
    ) {
      throw new BadRequestException('사업자등록번호 10자리를 입력해주세요.');
    }
    // 사업자번호는 국세청 확인용으로만 쓴다 — 확인(registered)되면 저장하지 않는다(개인정보 최소 보관).
    // 미등록·조회 장애는 #1167 정책대로 가입을 막지 않고 번호를 남겨 두며, 조회 장애분은 워커가 다시 확인해
    // 확인되는 대로 지운다(BusinessRegistrationNumberPurgeService). 번호는 로그에 남기지 않는다.
    const { registrationNumber, ntsResult } = await this.checkRegistrationNumber(
      dto.registrationNumber,
    );
    const business = await this.db.transaction(async (tx) => {
      // 기관 약관(이용약관·개인정보처리방침·기관회원 정보 이용) 동의를 확인한다. 이메일 가입은 register에서
      // 이미 저장했고, 소셜 로그인 계정은 여기서 함께 보낸 동의를 같은 트랜잭션에 저장한다.
      if (dto.agreements?.length) {
        const now = new Date().toISOString();
        const agreed = JSON.stringify(Object.fromEntries(dto.agreements.map((key) => [key, now])));
        await tx
          .update(users)
          .set({
            termsAgreements: sql`${agreed}::jsonb || coalesce(${users.termsAgreements}, '{}'::jsonb)`,
          })
          .where(eq(users.id, ownerUserId));
      }
      const [owner] = await tx
        .select({ termsAgreements: users.termsAgreements })
        .from(users)
        .where(eq(users.id, ownerUserId))
        .limit(1);
      const agreements =
        owner?.termsAgreements && typeof owner.termsAgreements === 'object'
          ? (owner.termsAgreements as Record<string, unknown>)
          : {};
      if (BUSINESS_TERMS_KEYS.some((key) => typeof agreements[key] !== 'string')) {
        throw new BadRequestException('기관 가입 필수 약관에 모두 동의해야 합니다.');
      }
      const [created] = await tx
        .insert(businesses)
        .values({
          name: dto.name ?? null,
          registrationNumber,
          ntsResult,
          phone: dto.phone ?? null,
          email: dto.email ?? null,
          type: dto.type,
          ownerUserId,
          // 기관 가입은 서류 심사 없이 자동 승인한다.
          verificationStatus: 'verified',
        })
        .returning();
      // 기업을 등록한 일반 회원은 기업 회원이 된다(BizAccessCover가 role로 콘솔 접근을 판단).
      // 관리자 권한은 낮추지 않는다.
      await tx
        .update(users)
        .set({ role: 'business' })
        .where(and(eq(users.id, ownerUserId), eq(users.role, 'user')));
      return created;
    });
    // 기관명/사업자번호는 알림에 싣지 않는다(개인정보 최소화) — id만 전달한다.
    await this.adminAlerts.notify('newBusinessAlert', 'admin.business', {
      businessId: business!.id,
    });
    return {
      ...business!,
      ...verificationStatusPresentation(business!.verificationStatus),
    };
  }

  private async checkRegistrationNumber(number: string | undefined): Promise<{
    registrationNumber: string | null;
    ntsResult: 'registered' | 'unregistered' | 'unavailable' | null;
  }> {
    if (!number) return { registrationNumber: null, ntsResult: null };
    try {
      const result = await this.ntsClient.lookupRegistration(number);
      return result === 'registered'
        ? { registrationNumber: null, ntsResult: 'registered' }
        : { registrationNumber: number, ntsResult: 'unregistered' };
    } catch (error) {
      // 번호는 남기지 않고 에러 이름만 기록한다 — NtsClient 버그로 번호가 계속 저장되는 것을 알아채기 위함.
      const name = error instanceof Error ? error.name : 'UnknownError';
      this.logger.warn(`NTS lookup failed at business signup (${name})`);
      return { registrationNumber: number, ntsResult: 'unavailable' };
    }
  }

  // 사업자번호·주소·연락처 등 민감 필드를 담은 전체 행이므로 소유자나 관리자만 볼 수 있다.
  async findById(id: string, user: AuthenticatedUser) {
    const [business] = await this.db
      .select()
      .from(businesses)
      .where(eq(businesses.id, id))
      .limit(1);
    if (!business) throw new NotFoundException('기업 정보를 찾을 수 없습니다.');
    if (business.ownerUserId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException('기업 정보 조회 권한이 없습니다.');
    }
    return { ...business, ...verificationStatusPresentation(business.verificationStatus) };
  }

  // 일반 사용자 공개 프로필용 — 비로그인 접근을 허용한다. 사업자등록번호·소유자 ID·nts 결과 등
  // 민감 필드는 제외하고, 배너/로고는 공개 URL로 변환해 반환한다(원본 파일 ID는 내리지 않는다).
  async findPublicById(id: string) {
    const [business] = await this.db
      .select({
        id: businesses.id,
        name: businesses.name,
        type: businesses.type,
        verificationStatus: businesses.verificationStatus,
        bannerImageFileId: businesses.bannerImageFileId,
        logoImageFileId: businesses.logoImageFileId,
        address: businesses.address,
        mapLatitude: businesses.mapLatitude,
        mapLongitude: businesses.mapLongitude,
        phone: businesses.phone,
        email: businesses.email,
        contentBlocks: businesses.contentBlocks,
        createdAt: businesses.createdAt,
      })
      .from(businesses)
      .where(eq(businesses.id, id))
      .limit(1);
    if (!business) throw new NotFoundException('기업 정보를 찾을 수 없습니다.');
    const urls = await this.filesService.resolvePublicUrls([
      business.bannerImageFileId,
      business.logoImageFileId,
    ]);
    return {
      id: business.id,
      name: business.name,
      type: business.type,
      address: business.address,
      mapLatitude: business.mapLatitude,
      mapLongitude: business.mapLongitude,
      phone: business.phone,
      email: business.email,
      contentBlocks: business.contentBlocks,
      createdAt: business.createdAt,
      bannerUrl: business.bannerImageFileId ? (urls.get(business.bannerImageFileId) ?? null) : null,
      logoUrl: business.logoImageFileId ? (urls.get(business.logoImageFileId) ?? null) : null,
      ...verificationStatusPresentation(business.verificationStatus),
    };
  }

  // 공개 프로필 하단 "이 기관의 챌린지"용 — 비로그인 접근을 허용한다. 공개 챌린지 목록과 같은
  // 기준(draft·비공개 제외)으로만 낸다. 프로필 조회와 동일하게 존재하지 않는 기업은 404다.
  async listPublicChallenges(businessId: string) {
    const [business] = await this.db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.id, businessId))
      .limit(1);
    if (!business) throw new NotFoundException('기업 정보를 찾을 수 없습니다.');
    const rows = await this.db
      .select({ challenge: challenges })
      .from(challenges)
      .where(
        and(
          eq(challenges.businessId, businessId),
          inArray(challenges.status, PUBLIC_CHALLENGE_STATUSES),
          eq(challenges.visibility, 'public'),
        ),
      )
      .orderBy(desc(challenges.createdAt))
      .limit(PUBLIC_CHALLENGES_MAX);
    const posterUrls = await this.filesService.resolvePublicUrls(
      rows.map(({ challenge }) => challenge.posterFileId),
    );
    return rows.map(({ challenge }) => ({
      id: challenge.id,
      title: challenge.title,
      status: challenge.status,
      category: challenge.category,
      startDate: challenge.startDate,
      endDate: challenge.endDate,
      posterUrl: challenge.posterFileId ? (posterUrls.get(challenge.posterFileId) ?? null) : null,
    }));
  }

  async findByOwner(ownerUserId: string) {
    const [business] = await this.db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerUserId, ownerUserId))
      .limit(1);
    return business
      ? { ...business, ...verificationStatusPresentation(business.verificationStatus) }
      : null;
  }

  async findByOwnerOrThrow(ownerUserId: string) {
    const business = await this.findByOwner(ownerUserId);
    if (!business) throw new ForbiddenException('기업 계정이 필요합니다.');
    return business;
  }

  async listMyChallenges(ownerUserId: string, cursor?: string, limit = 20) {
    // LIMIT·slice·hasMore가 모두 같은 clamped 값을 써야 한다 — SQL만 clamp하고
    // slice/hasMore는 검증 안 된 원본 limit을 쓰면 페이지 크기가 어긋난다.
    const pageSize = Math.min(
      Math.max(Number.isFinite(limit) ? Math.floor(limit) : 20, 1),
      LIST_MAX_LIMIT,
    );
    // 커서는 `${createdAt}|${id}`다. 한꺼번에 등록된 공고는 createdAt이 같고 DB는 마이크로초까지 저장하므로,
    // 시각만 비교하면 페이지 경계의 공고가 빠진다. 밀리초로 맞춘 시각과 id로 함께 정렬·비교한다.
    const createdAtMs = sql`date_trunc('milliseconds', ${challenges.createdAt})`;
    let where: SQL | undefined;
    if (cursor !== undefined) {
      const [createdAt = '', id] = cursor.split('|');
      const before = new Date(createdAt);
      if (Number.isNaN(before.getTime()) || (id !== undefined && !UUID_PATTERN.test(id))) {
        throw new BadRequestException('유효하지 않은 커서입니다.');
      }
      const beforeIso = before.toISOString();
      // id가 없는 커서는 배포 전에 열린 화면이 보내는 이전 형식이다.
      where = id
        ? sql`(${createdAtMs}, ${challenges.id}) < (${beforeIso}::timestamp, ${id}::uuid)`
        : sql`${createdAtMs} < ${beforeIso}::timestamp`;
    }
    const rows = await this.db
      .select({
        challenge: challenges,
        // 공고 관리 카드에 바로 보여줄 누적 조회수·신청수(미결제 신청 시도 제외).
        // 조회수는 대시보드·공고 통계와 같은 challenge_views 집계를 쓴다.
        viewCount: sql<number>`(select count(*)::int from ${challengeViews} where ${challengeViews.challengeId} = ${challenges.id})`,
        applicationCount: sql<number>`(select count(*)::int from ${applications} where ${applications.challengeId} = ${challenges.id} and ${effectiveApplicationCondition})`,
      })
      .from(challenges)
      .innerJoin(businesses, eq(businesses.id, challenges.businessId))
      .where(and(eq(businesses.ownerUserId, ownerUserId), where))
      .orderBy(desc(createdAtMs), desc(challenges.id))
      .limit(pageSize + 1);
    const hasMore = rows.length > pageSize;
    const items = rows.slice(0, pageSize).map(({ challenge, viewCount, applicationCount }) => ({
      ...challenge,
      viewCount: Number(viewCount ?? 0),
      applicationCount: Number(applicationCount ?? 0),
    }));
    const last = items.at(-1);
    const posterUrls = await this.filesService.resolvePublicUrls(
      items.map((item) => item.posterFileId),
    );
    const thumbnailUrls = await this.filesService.resolvePublicUrls(
      items.map((item) => item.thumbnailFileId),
    );
    return {
      items: items.map((item) => ({
        ...item,
        posterUrl: item.posterFileId ? (posterUrls.get(item.posterFileId) ?? null) : null,
        thumbnailUrl: item.thumbnailFileId
          ? (thumbnailUrls.get(item.thumbnailFileId) ?? null)
          : null,
      })),
      nextCursor: hasMore && last ? `${last.createdAt.toISOString()}|${last.id}` : null,
    };
  }

  async update(id: string, dto: UpdateBusinessDto, ownerUserId: string) {
    const [business] = await this.db
      .update(businesses)
      .set({
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.bannerImageFileId !== undefined && { bannerImageFileId: dto.bannerImageFileId }),
        ...(dto.logoImageFileId !== undefined && { logoImageFileId: dto.logoImageFileId }),
        ...(dto.address !== undefined && { address: dto.address }),
        ...(dto.mapLatitude !== undefined && { mapLatitude: dto.mapLatitude }),
        ...(dto.mapLongitude !== undefined && { mapLongitude: dto.mapLongitude }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.contentBlocks !== undefined && { contentBlocks: dto.contentBlocks }),
      })
      .where(and(eq(businesses.id, id), eq(businesses.ownerUserId, ownerUserId)))
      .returning();
    if (!business) throw new NotFoundException('기업 정보를 찾을 수 없거나 조회 권한이 없습니다.');
    return { ...business, ...verificationStatusPresentation(business.verificationStatus) };
  }
}
