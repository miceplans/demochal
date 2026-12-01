import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../db/drizzle.provider.js';
import { outboxEvents } from '../db/schema.js';
import { SqsService } from '../queue/sqs.service.js';

const MAX_ATTEMPTS = 5;
// dispatch 클레임 리스. handler(예: 구독 기기 병렬 Web Push, 요청당 타임아웃)보다 충분히 길어야 한다.
const DISPATCH_LEASE_MS = 5 * 60_000;
// dispatch 재시도 백오프 기준: 30초, 1분, 2분, 4분 뒤 재시도 → 5번째 실패에서 failed.
const DISPATCH_RETRY_BASE_MS = 30_000;

/**
 * dispatch handler가 일부만 실패했을 때 던진다. `retryPayload`가 행 payload를 대체해
 * 다음 시도는 남은 작업만 한다.
 */
export class DispatchRetryError extends Error {
  constructor(
    message: string,
    readonly retryPayload: unknown,
  ) {
    super(message);
    this.name = 'DispatchRetryError';
  }
}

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
   * SQS 없이 워커가 직접 처리하는 이벤트용(외부 호출이 느릴 수 있는 Web Push 등).
   *
   * 클레임과 처리를 분리한다: 짧은 트랜잭션에서 SKIP LOCKED로 행을 잡아 attempts를 올리고
   * `next_attempt_at`을 리스 만료 시각으로 밀어 둔 뒤 커밋하고, handler는 트랜잭션·row lock
   * 밖에서 실행한다. 처리 중 워커가 죽으면 리스가 지난 뒤 다른 호출이 다시 집는다.
   *
   * 실패하면 지수 백오프(DISPATCH_RETRY_BASE_MS × 2^(attempts-1)) 뒤 재시도하고, MAX_ATTEMPTS에서
   * failed로 확정한다. handler가 DispatchRetryError를 던지면 그 retryPayload로 행 payload를 바꿔
   * 다음 시도에서 남은 작업만 하게 한다(이미 성공한 부분 중복 방지).
   */
  async dispatch(
    eventType: string,
    handler: (payload: unknown) => Promise<void>,
    batchSize = 20,
  ): Promise<void> {
    const now = new Date();
    const claimed = await this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(outboxEvents)
        .where(
          and(
            eq(outboxEvents.eventType, eventType),
            eq(outboxEvents.status, 'pending'),
            or(isNull(outboxEvents.nextAttemptAt), lte(outboxEvents.nextAttemptAt, now)),
          ),
        )
        .orderBy(asc(outboxEvents.createdAt))
        .limit(batchSize)
        .for('update', { skipLocked: true });
      if (rows.length === 0) return [];
      await tx
        .update(outboxEvents)
        .set({
          attempts: sql`${outboxEvents.attempts} + 1`,
          nextAttemptAt: new Date(now.getTime() + DISPATCH_LEASE_MS),
        })
        .where(
          inArray(
            outboxEvents.id,
            rows.map((row) => row.id),
          ),
        );
      return rows.map((row) => ({ ...row, attempts: row.attempts + 1 }));
    });

    await Promise.all(claimed.map((row) => this.settleDispatch(row, handler)));
  }

  private async settleDispatch(
    row: { id: string; payload: unknown; attempts: number },
    handler: (payload: unknown) => Promise<void>,
  ): Promise<void> {
    // 마지막 시도 중 워커가 죽어 리스 만료로 다시 잡힌 행 — 한도를 넘었으니 처리하지 않고 확정한다.
    if (row.attempts > MAX_ATTEMPTS) {
      await this.db
        .update(outboxEvents)
        .set({ status: 'failed', nextAttemptAt: null })
        .where(eq(outboxEvents.id, row.id));
      return;
    }
    try {
      await handler(row.payload);
      await this.db
        .update(outboxEvents)
        .set({ status: 'sent', sentAt: new Date(), nextAttemptAt: null })
        .where(eq(outboxEvents.id, row.id));
    } catch (error) {
      this.logger.error(
        `Failed to dispatch outbox event ${row.id} (attempt ${row.attempts})`,
        error instanceof Error ? error.name : undefined,
      );
      const failed = row.attempts >= MAX_ATTEMPTS;
      await this.db
        .update(outboxEvents)
        .set({
          status: failed ? 'failed' : 'pending',
          nextAttemptAt: failed
            ? null
            : new Date(Date.now() + DISPATCH_RETRY_BASE_MS * 2 ** (row.attempts - 1)),
          ...(error instanceof DispatchRetryError ? { payload: error.retryPayload } : {}),
        })
        .where(eq(outboxEvents.id, row.id));
    }
  }
}
