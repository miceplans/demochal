import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, inArray, lt, or, sql } from 'drizzle-orm';
import { env } from '../../../config/env.js';
import { DRIZZLE, type Database } from '../../../db/drizzle.provider.js';
import {
  applicationEmails,
  applications,
  businesses,
  challenges,
  users,
} from '../../../db/schema.js';
import {
  renderApplicationEmail,
  type ApplicationEmailJobMessage,
  type ApplicationEmailResult,
} from './application-email.js';
import { EMAIL_SEND_LEASE_MS, EmailSendInFlightError } from './notification-email.processor.js';
import { SesEmailClient } from './ses-email.client.js';

export type ApplicationEmailOutcome = 'sent' | 'already_sent' | 'missing' | 'recipient_missing';

const leaseCutoff = sql`now() - make_interval(secs => ${EMAIL_SEND_LEASE_MS / 1000})`;

// worker.ts의 이메일 큐 루프가 호출한다. 정상 반환은 메시지 확인, 예외는 SQS 재시도(이후 DLQ)다.
@Injectable()
export class ApplicationEmailProcessorService {
  private readonly logger = new Logger(ApplicationEmailProcessorService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly ses: SesEmailClient,
  ) {}

  async process({ payload }: ApplicationEmailJobMessage): Promise<ApplicationEmailOutcome> {
    const id = payload.applicationEmailId;
    const [row] = await this.db
      .select({
        email: applicationEmails,
        applicantName: users.name,
        recipient: users.email,
        withdrawnAt: users.withdrawnAt,
        challengeTitle: challenges.title,
        inquiryContact: challenges.inquiryContact,
        businessName: businesses.name,
      })
      .from(applicationEmails)
      .innerJoin(applications, eq(applicationEmails.applicationId, applications.id))
      .innerJoin(users, eq(applications.userId, users.id))
      .innerJoin(challenges, eq(applications.challengeId, challenges.id))
      .innerJoin(businesses, eq(challenges.businessId, businesses.id))
      .where(eq(applicationEmails.id, id))
      .limit(1);
    if (!row) {
      this.logger.warn(`Application email ${id}: not found, skipping`);
      return 'missing';
    }
    if (row.email.status === 'sent') return 'already_sent';
    if (!row.recipient || row.withdrawnAt) {
      // 탈퇴한 지원자 — 재시도해도 보낼 수 없으므로 실패로 확정한다.
      await this.setFailed(id);
      return 'recipient_missing';
    }

    // SQS는 중복 전달될 수 있어 SES 호출 전에 행을 선점한다. 워커가 죽어 남은 'sending'은 리스가 지나면 넘겨받는다.
    const [claimed] = await this.db
      .update(applicationEmails)
      .set({ status: 'sending', claimedAt: sql`now()` })
      .where(
        and(
          eq(applicationEmails.id, id),
          or(
            inArray(applicationEmails.status, ['queued', 'failed']),
            and(
              eq(applicationEmails.status, 'sending'),
              lt(applicationEmails.claimedAt, leaseCutoff),
            ),
          ),
        ),
      )
      .returning({ id: applicationEmails.id });
    if (!claimed) throw new EmailSendInFlightError(`Application email ${id} is being sent`);

    try {
      await this.ses.send({
        to: row.recipient,
        ...renderApplicationEmail({
          subject: row.email.subject,
          body: row.email.body,
          result: row.email.result as ApplicationEmailResult,
          applicantName: row.applicantName,
          challengeTitle: row.challengeTitle,
          businessName: row.businessName ?? '주최 기관',
          inquiryContact: row.inquiryContact,
          frontendOrigin: env.frontendOrigins[0] ?? 'http://localhost:3000',
        }),
      });
    } catch (error) {
      // SES 오류 메시지에는 수신 주소가 섞일 수 있어 이름만 남긴다.
      const name = error instanceof Error ? error.name : 'UnknownError';
      this.logger.error(`Application email ${id}: SES send failed (${name}), will retry`);
      await this.setFailed(id);
      throw error;
    }
    await this.db
      .update(applicationEmails)
      .set({ status: 'sent', sentAt: sql`now()` })
      .where(eq(applicationEmails.id, id));
    return 'sent';
  }

  private async setFailed(id: string) {
    await this.db
      .update(applicationEmails)
      .set({ status: 'failed' })
      .where(eq(applicationEmails.id, id));
  }
}
