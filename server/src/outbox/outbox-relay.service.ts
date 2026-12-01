import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../db/drizzle.provider.js';
import { outboxEvents } from '../db/schema.js';
import { SqsService } from '../queue/sqs.service.js';

const MAX_ATTEMPTS = 5;

@Injectable()
export class OutboxRelayService {
  private readonly logger = new Logger(OutboxRelayService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly sqsService: SqsService,
  ) {}

  /**
   * Sends every pending `eventType` row to `queueUrl`, marking each sent on
   * success. A row that keeps failing is left `pending` for the next call to
   * retry, up to MAX_ATTEMPTS, after which it's marked `failed` (needs manual
   * requeue — no DLQ for the outbox table itself yet).
   *
   * Safe to run from several worker replicas: pending rows are claimed with
   * `FOR UPDATE SKIP LOCKED`. A crash between the SQS send and the commit can
   * still double-send a row, which consumers tolerate (SQS is at-least-once).
   *
   * `includeEventId` wraps the row payload in an `{ eventId, payload }`
   * envelope so the consumer can key idempotent side effects (e.g. SES
   * sends) on the outbox event id; without it the bare payload is sent.
   */
  async relay(
    eventType: string,
    queueUrl: string,
    batchSize = 10,
    options?: { includeEventId?: boolean },
  ): Promise<void> {
    // Rows are claimed with FOR UPDATE SKIP LOCKED inside one transaction, so
    // concurrent relay callers (multiple worker replicas) never pick the same row.
    await this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(outboxEvents)
        .where(and(eq(outboxEvents.eventType, eventType), eq(outboxEvents.status, 'pending')))
        .orderBy(asc(outboxEvents.createdAt))
        .limit(batchSize)
        .for('update', { skipLocked: true });

      for (const row of rows) {
        try {
          const body = options?.includeEventId
            ? { eventId: row.id, payload: row.payload }
            : row.payload;
          await this.sqsService.sendMessage(queueUrl, body);
          await tx
            .update(outboxEvents)
            .set({ status: 'sent', sentAt: new Date() })
            .where(eq(outboxEvents.id, row.id));
        } catch (error) {
          const attempts = row.attempts + 1;
          this.logger.error(`Failed to relay outbox event ${row.id} (attempt ${attempts})`, error);
          await tx
            .update(outboxEvents)
            .set({ attempts, status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending' })
            .where(eq(outboxEvents.id, row.id));
        }
      }
    });
  }

  /**
   * SQS 없이 워커가 직접 처리하는 이벤트용. relay()와 같은 SKIP LOCKED 클레임·재시도 규칙으로
   * pending 행을 `handler`에 넘기고, 성공하면 sent, 실패하면 attempts를 올린다(MAX_ATTEMPTS 후 failed).
   */
  async dispatch(
    eventType: string,
    handler: (payload: unknown) => Promise<void>,
    batchSize = 10,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(outboxEvents)
        .where(and(eq(outboxEvents.eventType, eventType), eq(outboxEvents.status, 'pending')))
        .orderBy(asc(outboxEvents.createdAt))
        .limit(batchSize)
        .for('update', { skipLocked: true });

      for (const row of rows) {
        try {
          await handler(row.payload);
          await tx
            .update(outboxEvents)
            .set({ status: 'sent', sentAt: new Date() })
            .where(eq(outboxEvents.id, row.id));
        } catch (error) {
          const attempts = row.attempts + 1;
          this.logger.error(
            `Failed to dispatch outbox event ${row.id} (attempt ${attempts})`,
            error instanceof Error ? error.name : undefined,
          );
          await tx
            .update(outboxEvents)
            .set({ attempts, status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending' })
            .where(eq(outboxEvents.id, row.id));
        }
      }
    });
  }
}
