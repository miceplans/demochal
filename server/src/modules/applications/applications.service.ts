import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { DRIZZLE, type Database, type DbTx } from '../../db/drizzle.provider.js';
import {
  applicationEmails,
  applications,
  businesses,
  challenges,
  files,
  orders,
  teamMembers,
  teams,
  users,
} from '../../db/schema.js';
import type { ApplyChallengeDto } from './dto/apply-challenge.dto.js';
import type { UpdateApplicationDto } from './dto/update-application.dto.js';
import { effectiveApplicationCondition } from './effective-application.js';
import { fileAnswerIds, validateFormAnswers, type FormAnswer } from './form-answers.js';
import { requiresSemochallPayment } from '../challenges/challenge-fee-payment.js';
import { NotificationsService } from '../notifications/notifications.service.js';

// Toss orderName 상한은 100자 — 그 이상의 챌린지 제목이 checkout 오픈을 막지 않게 잘라낸다.
function tossOrderName(title: string) {
  const trimmed = title.trim();
  if (!trimmed) return '챌린지 참가 신청';
  return trimmed.length > 100 ? `${trimmed.slice(0, 99)}…` : trimmed;
}

/** 지원자에게 내려주는 응답 — 발표 전 평가와 담당자 메모는 주최자 전용이라 싣지 않는다. */
function forApplicant(application: typeof applications.$inferSelect) {
  return { ...application, evaluation: 'undecided', managerMemo: null };
}

@Injectable()
export class ApplicationsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly notificationsService: NotificationsService,
  ) {}

  async apply(dto: ApplyChallengeDto, userId: string) {
    return this.db.transaction(async (tx) => {
      const [challenge] = await tx
        .select({
          id: challenges.id,
          price: challenges.price,
          feePaymentMethod: challenges.feePaymentMethod,
          title: challenges.title,
          status: challenges.status,
          startDate: challenges.startDate,
          endDate: challenges.endDate,
          applicationForm: challenges.applicationForm,
          visibility: challenges.visibility,
          recruitMethod: challenges.recruitMethod,
          capacity: challenges.capacity,
        })
        .from(challenges)
        .where(eq(challenges.id, dto.challengeId))
        .limit(1)
        // 같은 공고의 신청을 직렬화한다 — 아래 중복·정원 검사와 INSERT 사이에 다른 신청이
        // 끼어들지 못한다. FK 검사(KEY SHARE)는 막지 않도록 NO KEY UPDATE를 쓴다.
        .for('no key update');
      if (!challenge) throw new NotFoundException('챌린지를 찾을 수 없습니다.');
      // Private visibility is a hard access boundary, including retries that
      // would otherwise reuse or replace a pending payment order.
      if (challenge.visibility === 'private') {
        throw new BadRequestException('신청을 받지 않는 챌린지입니다.');
      }
      // Idempotent for (userId, challengeId): a retry after a lost response,
      // SDK rejection, or resubmission reuses the existing application and its
      // payable pending order instead of duplicating rows.
      const [existing] = await tx
        .select()
        .from(applications)
        .where(and(eq(applications.challengeId, challenge.id), eq(applications.userId, userId)))
        .limit(1);
      if (existing) {
        return {
          ...forApplicant(existing),
          order: await this.orderForApplication(tx, existing.id, userId, challenge),
        };
      }

      // 모집 기간·상태 검사는 신규 신청에만 강제한다 — 위 멱등 재사용(재결제 포함)은
      // 공고가 마감된 뒤에도 계속 동작해야 기존 신청자의 재시도가 좌초하지 않는다.
      const now = new Date();
      if (
        challenge.status !== 'published' ||
        challenge.startDate.getTime() > now.getTime() ||
        challenge.endDate.getTime() < now.getTime()
      ) {
        throw new BadRequestException('신청을 받지 않는 챌린지입니다.');
      }

      // 외부 접수 공고는 앱 안에서 신청·결제를 받지 않는다(recruitUrl로 이동).
      if (challenge.recruitMethod === 'external') {
        throw new BadRequestException('외부 접수 챌린지는 앱에서 신청할 수 없습니다.');
      }
      // 정원은 실제 접수된 신청(무료 접수 + 결제 완료) 기준으로 센다.
      if (challenge.capacity !== null && challenge.capacity !== undefined) {
        const [accepted] = await tx
          .select({ total: count() })
          .from(applications)
          .where(and(eq(applications.challengeId, challenge.id), effectiveApplicationCondition));
        if (Number(accepted?.total ?? 0) >= challenge.capacity) {
          throw new BadRequestException('모집 정원이 마감된 챌린지입니다.');
        }
      }

      if (dto.thirdPartyConsent !== true) {
        throw new BadRequestException('개인정보 제3자 제공에 동의해야 신청할 수 있습니다.');
      }
      const formAnswers = validateFormAnswers(challenge.applicationForm, dto.formAnswers);
      await this.assertOwnedFileAnswers(tx, formAnswers, userId);

      const [application] = await tx
        .insert(applications)
        .values({
          challengeId: dto.challengeId,
          userId,
          role: dto.role,
          teammates: dto.teammates ?? [],
          formAnswers,
          thirdPartyConsentedAt: now,
        })
        .returning();
      if (!application) throw new Error('Failed to create application');

      // Free challenges (price 0) have nothing to bill — see AdsService.create for
      // the paid-order counterpart of this same pending -> Toss webhook -> paid flow.
      // 계좌 이체·주최 측 결제 링크로 받는 공고는 주최 측이 직접 정산하므로 무료처럼 바로 접수한다.
      if (requiresSemochallPayment(challenge)) {
        return {
          ...application,
          order: await this.createPendingOrder(tx, application.id, userId, challenge),
        };
      }

      // 무료·직접 납부 신청은 여기서 바로 접수 완료. 유료 신청은 결제 확정(OrdersService.settleOrderPaid)에서 알린다.
      await this.notificationsService.create(
        userId,
        'application.submitted',
        {
          applicationId: application.id,
          challengeId: challenge.id,
          challengeTitle: challenge.title,
        },
        tx,
      );
      return { ...application, order: null };
    });
  }

  /**
   * 유료 신청의 결제 가능한 주문을 돌려준다. 아직 pending인 주문은 재사용하고,
   * 취소/만료 등 미결제 터미널 상태에 도달한 주문이면 재결제용 pending 주문을 새로 만든다.
   * 이미 paid면 null(결제할 것이 없음)이다.
   */
  private async orderForApplication(
    tx: DbTx,
    applicationId: string,
    userId: string,
    challenge: { id: string; price: number; feePaymentMethod: string; title: string },
  ) {
    if (!requiresSemochallPayment(challenge)) return null;
    const [latest] = await tx
      .select()
      .from(orders)
      .where(eq(orders.applicationId, applicationId))
      .orderBy(desc(orders.createdAt))
      .limit(1);
    if (latest?.status === 'paid') return null;
    if (latest?.status === 'pending') {
      return { id: latest.id, amount: latest.amount, name: tossOrderName(challenge.title) };
    }
    return this.createPendingOrder(tx, applicationId, userId, challenge);
  }

  private async createPendingOrder(
    tx: DbTx,
    applicationId: string,
    userId: string,
    challenge: { id: string; price: number; title: string },
  ) {
    const [order] = await tx
      .insert(orders)
      .values({
        applicationId,
        userId,
        amount: challenge.price,
        status: 'pending',
      })
      .returning();
    if (!order) throw new Error('Failed to create order');

    // The client settles this pending order via Toss and watches it through
    // GET /orders/{id} — orderId/amount feed the payment request, name the
    // Toss orderName display.
    return { id: order.id, amount: order.amount, name: tossOrderName(challenge.title) };
  }

  // 마이페이지 지원현황 테이블(챌린지/협회/결과)에 바로 그릴 수 있게
  // 챌린지 제목과 주최 기업명을 함께 남긴다.
  async listForUser(userId: string) {
    const rows = await this.db
      .select({
        application: applications,
        challengeTitle: challenges.title,
        businessName: businesses.name,
      })
      .from(applications)
      .innerJoin(challenges, eq(applications.challengeId, challenges.id))
      .innerJoin(businesses, eq(challenges.businessId, businesses.id))
      .where(eq(applications.userId, userId))
      .orderBy(desc(applications.createdAt));
    return rows.map(({ application, challengeTitle, businessName }) => ({
      ...forApplicant(application),
      challengeTitle,
      businessName,
    }));
  }

  async listForBusinessOwner(
    ownerUserId: string,
    filters: { challengeId?: string; status?: string },
  ) {
    const conditions = [eq(businesses.ownerUserId, ownerUserId)];
    if (filters.challengeId) conditions.push(eq(applications.challengeId, filters.challengeId));
    if (filters.status) conditions.push(eq(applications.status, filters.status));
    const query = this.db
      .select({
        application: applications,
        challengeTitle: challenges.title,
        applicantName: users.name,
      })
      .from(applications)
      .innerJoin(challenges, eq(applications.challengeId, challenges.id))
      .innerJoin(businesses, eq(challenges.businessId, businesses.id))
      .innerJoin(users, eq(applications.userId, users.id))
      .where(and(...conditions, effectiveApplicationCondition))
      .orderBy(desc(applications.createdAt));
    // 공고 하나를 볼 때는 자르지 않는다 — 결과 메일 대상에서 지원자가 조용히 빠지면 안 된다.
    const rows = await (filters.challengeId ? query : query.limit(100));
    const latestEmails = await this.latestEmailsFor(rows.map(({ application }) => application.id));
    const teamNames = await this.teamNamesFor(
      rows.map(({ application }) => ({
        challengeId: application.challengeId,
        userId: application.userId,
      })),
    );
    // 여러 공고의 지원서를 한 표로 볼 때 행사명 열을 그릴 수 있게 챌린지 제목을 함께 남긴다.
    // 신청자명·팀명은 지원서 관리 표에 실제 값으로 보여주기 위해 함께 내려준다(제3자 제공 동의 범위).
    return rows.map(({ application, challengeTitle, applicantName }) => ({
      ...application,
      challengeTitle,
      applicantName: applicantName ?? undefined,
      teamName: teamNames.get(`${application.challengeId}:${application.userId}`),
      lastEmail: latestEmails.get(application.id),
    }));
  }

  // 지원서별 가장 최근 결과 메일의 발송 상태.
  private async latestEmailsFor(applicationIds: string[]) {
    if (applicationIds.length === 0) return new Map();
    const rows = await this.db
      .selectDistinctOn([applicationEmails.applicationId], {
        applicationId: applicationEmails.applicationId,
        status: applicationEmails.status,
        result: applicationEmails.result,
        createdAt: applicationEmails.createdAt,
        sentAt: applicationEmails.sentAt,
      })
      .from(applicationEmails)
      .where(inArray(applicationEmails.applicationId, applicationIds))
      .orderBy(applicationEmails.applicationId, desc(applicationEmails.createdAt));
    return new Map(rows.map(({ applicationId, ...email }) => [applicationId, email]));
  }

  // 같은 챌린지에서 신청자가 팀장이거나 수락된 팀원인 팀의 이름. 팀장 팀을 우선한다.
  private async teamNamesFor(pairs: { challengeId: string; userId: string }[]) {
    const names = new Map<string, string>();
    if (pairs.length === 0) return names;
    const challengeIds = [...new Set(pairs.map((pair) => pair.challengeId))];
    const userIds = [...new Set(pairs.map((pair) => pair.userId))];
    const led = await this.db
      .select({ challengeId: teams.challengeId, userId: teams.leaderUserId, title: teams.title })
      .from(teams)
      .where(and(inArray(teams.challengeId, challengeIds), inArray(teams.leaderUserId, userIds)))
      .orderBy(desc(teams.createdAt));
    const joined = await this.db
      .select({ challengeId: teams.challengeId, userId: teamMembers.userId, title: teams.title })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(
        and(
          inArray(teams.challengeId, challengeIds),
          inArray(teamMembers.userId, userIds),
          eq(teamMembers.status, 'accepted'),
        ),
      )
      .orderBy(desc(teamMembers.createdAt));
    for (const row of [...led, ...joined]) {
      const key = `${row.challengeId}:${row.userId}`;
      if (!names.has(key)) names.set(key, row.title);
    }
    return names;
  }

  // Visible to the applicant themselves, or to the business that owns the challenge.
  async findById(id: string, userId: string) {
    const row = await this.findWithBusinessOwner(id);
    if (!row || (row.application.userId !== userId && row.businessOwnerId !== userId)) {
      throw new NotFoundException('신청 내역을 찾을 수 없습니다.');
    }
    if (row.application.userId !== userId) {
      const [visible] = await this.db
        .select({ id: applications.id })
        .from(applications)
        .where(and(eq(applications.id, id), effectiveApplicationCondition))
        .limit(1);
      if (!visible) throw new NotFoundException('Application not found');
      return row.application;
    }
    return forApplicant(row.application);
  }

  async findAttachment(id: string, fileId: string, userId: string) {
    const application = await this.findById(id, userId);
    const answers = application.formAnswers as FormAnswer[];
    if (
      !Array.isArray(answers) ||
      !answers.some(
        (answer) => answer.type === 'file' && fileAnswerIds(answer.value).includes(fileId),
      )
    ) {
      throw new NotFoundException('File not found');
    }
    const [file] = await this.db
      .select()
      .from(files)
      .where(
        and(
          eq(files.id, fileId),
          eq(files.uploaderUserId, application.userId),
          eq(files.bucket, 'private'),
          eq(files.uploadStatus, 'ready'),
        ),
      )
      .limit(1);
    if (!file) throw new NotFoundException('File not found');
    return file;
  }

  // 지원자 본인이 내용을 고치는 것은 심사가 시작되기 전(pending/submitted/needs_revision)까지만 허용한다.
  private static readonly APPLICANT_EDIT_LOCKED_STATUSES = ['reviewing', 'accepted', 'rejected'];

  // The applicant may edit content fields (role/teammates/formAnswers); only the
  // business that owns the challenge may review (status/evaluation/memo). Each
  // branch whitelists its own fields so the two never mix.
  async update(id: string, dto: UpdateApplicationDto, userId: string) {
    const row = await this.findWithBusinessOwner(id);
    if (!row) {
      throw new NotFoundException('신청 내역을 찾을 수 없습니다.');
    }
    const { application, businessOwnerId, applicationForm, challengeTitle } = row;

    if (application.userId === userId) {
      if (ApplicationsService.APPLICANT_EDIT_LOCKED_STATUSES.includes(application.status)) {
        throw new ConflictException('현재 상태에서는 지원서를 수정할 수 없습니다.');
      }
      if (dto.role === undefined && dto.teammates === undefined && dto.formAnswers === undefined) {
        return forApplicant(application);
      }
      const formAnswers =
        dto.formAnswers === undefined
          ? undefined
          : validateFormAnswers(applicationForm, dto.formAnswers);
      if (formAnswers) await this.assertOwnedFileAnswers(this.db, formAnswers, userId);

      // 수정 요청(needs_revision)을 받은 지원서를 고치면 다시 제출(submitted)로 돌려 사업주 검토 대상에
      // 올리고, 사업주에게 같은 트랜잭션으로 알린다. 조건부 UPDATE라 동시에 사업주가 상태를 바꿨다면
      // 상태 전이 없이 내용만 저장된다.
      const resubmit = application.status === 'needs_revision';
      return this.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(applications)
          .set({
            ...(dto.role !== undefined && { role: dto.role }),
            ...(dto.teammates !== undefined && { teammates: dto.teammates }),
            ...(formAnswers !== undefined && { formAnswers }),
            ...(resubmit && { status: 'submitted' }),
          })
          .where(
            resubmit
              ? and(eq(applications.id, id), eq(applications.status, 'needs_revision'))
              : eq(applications.id, id),
          )
          .returning();
        if (!updated) {
          if (!resubmit) throw new NotFoundException('신청 내역을 찾을 수 없습니다.');
          throw new ConflictException(
            '지원서 상태가 바뀌었습니다. 새로고침 후 다시 시도해 주세요.',
          );
        }
        if (resubmit) {
          await this.notificationsService.create(
            businessOwnerId,
            'application.resubmitted',
            { applicationId: id, challengeId: application.challengeId, challengeTitle },
            tx,
          );
        }
        return forApplicant(updated);
      });
    }

    if (businessOwnerId === userId) {
      const [updated] = await this.db
        .update(applications)
        .set({
          ...(dto.status !== undefined && { status: dto.status }),
          ...(dto.evaluation !== undefined && { evaluation: dto.evaluation }),
          ...(dto.managerMemo !== undefined && { managerMemo: dto.managerMemo }),
        })
        .where(eq(applications.id, id))
        .returning();
      if (!updated) throw new NotFoundException('신청 내역을 찾을 수 없습니다.');
      return updated;
    }

    throw new NotFoundException('신청 내역을 찾을 수 없습니다.');
  }

  // 지원서 생성·수정 경로 공통 — 파일 답변의 모든 파일은 본인 소유의 업로드 완료된 private 파일이어야 한다.
  private async assertOwnedFileAnswers(
    db: Database | DbTx,
    formAnswers: FormAnswer[],
    userId: string,
  ) {
    const fileIds = [
      ...new Set(
        formAnswers
          .filter((answer) => answer.type === 'file')
          .flatMap((answer) => fileAnswerIds(answer.value)),
      ),
    ];
    if (!fileIds.length) return;
    const ownedFiles = await db
      .select({ id: files.id })
      .from(files)
      .where(
        and(
          inArray(files.id, fileIds),
          eq(files.uploaderUserId, userId),
          eq(files.bucket, 'private'),
          eq(files.uploadStatus, 'ready'),
        ),
      );
    if (ownedFiles.length !== fileIds.length) {
      // 초안에 남은 오래된 파일 ID가 원인인 경우가 많아, 클라이언트가 해당 파일만 걷어낼 수 있게 ID를 내려준다.
      const owned = new Set(ownedFiles.map((file) => file.id));
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: '유효하지 않은 첨부파일이 있습니다. 해당 파일을 다시 첨부해 주세요.',
        invalidFileIds: fileIds.filter((id) => !owned.has(id)),
      });
    }
  }

  private async findWithBusinessOwner(id: string) {
    const [row] = await this.db
      .select({
        application: applications,
        businessOwnerId: businesses.ownerUserId,
        price: challenges.price,
        // 지원자 본인 수정 경로에서 답변 유효성 검사(validateFormAnswers)의 기준 질문 목록.
        applicationForm: challenges.applicationForm,
        challengeTitle: challenges.title,
      })
      .from(applications)
      .innerJoin(challenges, eq(applications.challengeId, challenges.id))
      .innerJoin(businesses, eq(challenges.businessId, businesses.id))
      .where(eq(applications.id, id))
      .limit(1);
    return row;
  }
}
