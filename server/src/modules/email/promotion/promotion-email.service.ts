import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { env } from '../../../config/env.js';
import { DRIZZLE, type Database } from '../../../db/drizzle.provider.js';
import { emailMessages, emailThreads, promotionEmails } from '../../../db/schema.js';
import { OutboxService } from '../../../outbox/outbox.service.js';
import { SUPPORT_EMAIL_EVENT } from '../../notifications/email/support-email.js';
import { extractAddress, PROMOTION_EMAIL } from '../email.types.js';
import { renderPromotionEmail } from './promotion-email.js';

// TODO: 평일 오전 10시(KST) 발송 스캔에서 호출한다. 발송 대상 기준이 정해지면 worker.ts에 연결한다.
@Injectable()
export class PromotionEmailService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly outboxService: OutboxService,
  ) {}

  /**
   * 홍보 메일 한 통을 발송 대기열에 넣는다. 이미 보낸 주소면 아무것도 하지 않는다.
   * 발송 기록과 대기열 등록이 한 트랜잭션이라, 동시에 실행돼도 한 번만 등록된다.
   */
  async enqueue(recipient: { email: string; theme: string }): Promise<'queued' | 'already_sent'> {
    const recipientEmail = extractAddress(recipient.email).toLowerCase();
    const origin = env.frontendOrigins[0] ?? 'http://localhost:3000';
    const { subject, html, text } = renderPromotionEmail(recipient.theme, origin);
    return this.db.transaction(async (tx) => {
      const [record] = await tx
        .insert(promotionEmails)
        .values({ recipientEmail, theme: recipient.theme })
        .onConflictDoNothing({ target: promotionEmails.recipientEmail })
        .returning({ id: promotionEmails.id });
      if (!record) return 'already_sent';

      const [thread] = await tx
        .insert(emailThreads)
        .values({ subject, mailbox: 'promotion' })
        .returning({ id: emailThreads.id });
      if (!thread) throw new Error('Failed to create promotion email thread');
      const [message] = await tx
        .insert(emailMessages)
        .values({
          threadId: thread.id,
          direction: 'OUTBOUND',
          messageId: `${randomUUID()}@semochall.com`,
          fromAddress: PROMOTION_EMAIL,
          toAddresses: [recipientEmail],
          subject,
          textBody: text,
          htmlBody: html,
          deliveryStatus: 'QUEUED',
          sentAt: new Date(),
        })
        .returning({ id: emailMessages.id });
      if (!message) throw new Error('Failed to create promotion email message');
      await tx
        .update(promotionEmails)
        .set({ messageId: message.id })
        .where(eq(promotionEmails.id, record.id));
      await this.outboxService.enqueue(tx, SUPPORT_EMAIL_EVENT, { messageId: message.id });
      return 'queued';
    });
  }
}
