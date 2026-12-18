import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { applicationEmails, applications, businesses, challenges } from '../../db/schema.js';
import { OutboxService } from '../../outbox/outbox.service.js';
import {
  APPLICATION_EMAIL_EVENT,
  usesResultPlaceholder,
  type ApplicationEmailPayload,
  type ApplicationEmailResult,
} from '../notifications/email/application-email.js';
import { isEmailDeliveryConfigured } from '../notifications/email/notification-email.js';
import type { SendApplicationEmailsDto } from './dto/send-application-emails.dto.js';
import { effectiveApplicationCondition } from './effective-application.js';

/** 평가상태가 우선이고, 평가 없이 신청 상태만 합격·불합격으로 바꾼 지원서도 같은 결과로 본다. */
export function applicationResult(row: {
  evaluation: string;
  status: string;
}): ApplicationEmailResult {
  if (row.evaluation === 'pass' || row.evaluation === 'fail') return row.evaluation;
  if (row.status === 'accepted') return 'pass';
  if (row.status === 'rejected') return 'fail';
  return 'undecided';
}

@Injectable()
export class ApplicationEmailsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly outboxService: OutboxService,
  ) {}

  /**
   * 결과 메일을 발송 대기열에 넣는다. 발송 기록·신청 상태·outbox가 한 트랜잭션이라 함께 커밋되고,
   * 실제 발송은 워커가 한다. 하나라도 보낼 수 없는 지원서가 섞이면 전체를 거부한다.
   */
  async send(dto: SendApplicationEmailsDto, userId: string): Promise<{ queued: number }> {
    if (!isEmailDeliveryConfigured()) {
      throw new ServiceUnavailableException('지금은 메일을 보낼 수 없습니다.');
    }
    return this.db.transaction(async (tx) => {
      const [challenge] = await tx
        .select({ status: challenges.status, endDate: challenges.endDate })
        .from(challenges)
        .innerJoin(businesses, eq(challenges.businessId, businesses.id))
        .where(and(eq(challenges.id, dto.challengeId), eq(businesses.ownerUserId, userId)))
        .limit(1);
      if (!challenge) throw new NotFoundException('챌린지를 찾을 수 없습니다.');
      if (challenge.status !== 'closed' && challenge.endDate.getTime() > Date.now()) {
        throw new ConflictException('접수가 끝난 뒤에 결과 메일을 보낼 수 있습니다.');
      }

      // 발송하는 동안 평가가 바뀌어 메일과 신청 상태가 어긋나지 않게 잠근다.
      const rows = await tx
        .select({
          id: applications.id,
          evaluation: applications.evaluation,
          status: applications.status,
        })
        .from(applications)
        .where(
          and(
            eq(applications.challengeId, dto.challengeId),
            inArray(applications.id, dto.applicationIds),
            effectiveApplicationCondition,
          ),
        )
        .orderBy(applications.id)
        .for('update');
      if (rows.length !== dto.applicationIds.length) {
        throw new BadRequestException('메일을 보낼 수 없는 지원서가 포함되어 있습니다.');
      }
      const recipients = rows.map((row) => ({ id: row.id, result: applicationResult(row) }));
      if (
        usesResultPlaceholder(dto.subject, dto.body) &&
        recipients.some(({ result }) => result === 'undecided')
      ) {
        throw new BadRequestException(
          '합격·불합격이 정해지지 않은 지원자에게는 {결과}를 넣어 보낼 수 없습니다.',
        );
      }

      const emails = await tx
        .insert(applicationEmails)
        .values(
          recipients.map(({ id, result }) => ({
            applicationId: id,
            requestId: dto.requestId,
            sentByUserId: userId,
            subject: dto.subject,
            body: dto.body,
            result,
          })),
        )
        .onConflictDoNothing({
          target: [applicationEmails.requestId, applicationEmails.applicationId],
        })
        .returning({ id: applicationEmails.id });
      // 응답을 잃은 요청의 재시도 — 이미 접수됐으므로 같은 결과만 돌려준다.
      if (emails.length === 0) return { queued: recipients.length };

      if (dto.publishResult) {
        for (const [result, status] of [
          ['pass', 'accepted'],
          ['fail', 'rejected'],
        ] as const) {
          const ids = recipients.filter((row) => row.result === result).map((row) => row.id);
          if (ids.length > 0) {
            await tx.update(applications).set({ status }).where(inArray(applications.id, ids));
          }
        }
      }
      for (const { id } of emails) {
        const payload: ApplicationEmailPayload = { applicationEmailId: id };
        await this.outboxService.enqueue(tx, APPLICATION_EMAIL_EVENT, payload);
      }
      return { queued: recipients.length };
    });
  }
}
