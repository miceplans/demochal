import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { DEFAULT_THROTTLE } from './common/throttling/throttling.js';
import { DbModule } from './db/db.module.js';
import { QueueModule } from './queue/queue.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { VerificationsModule } from './modules/verifications/verifications.module.js';
import { EmailModule } from './modules/email/email.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { MetricsModule } from './modules/metrics/metrics.module.js';

// Subset of AppModule needed to process background jobs. Shares the same
// NotificationsModule as the HTTP app — only the entry point (worker.ts vs main.ts)
// differs; no HTTP listener is started here.
// PaymentsModule backs the refund_pending retry scan, VerificationsModule the business
// document retention scan, MetricsModule the Grafana business metrics (worker.ts).
// ThrottlerModule is required because AuthModule (pulled in transitively) declares
// LoginAttemptThrottlerGuard, which needs THROTTLER:MODULE_OPTIONS to resolve.
@Module({
  imports: [
    ThrottlerModule.forRoot({ throttlers: [DEFAULT_THROTTLE] }),
    DbModule,
    QueueModule,
    OutboxModule,
    NotificationsModule,
    VerificationsModule,
    EmailModule,
    PaymentsModule,
    MetricsModule,
  ],
})
export class WorkerModule {}
