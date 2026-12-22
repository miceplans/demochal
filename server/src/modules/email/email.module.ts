import { Module } from '@nestjs/common';
import { OutboxModule } from '../../outbox/outbox.module.js';
import { EmailService } from './email.service.js';
import { PromotionEmailScanService } from './promotion/promotion-email-scan.service.js';
import { PromotionEmailService } from './promotion/promotion-email.service.js';

@Module({
  imports: [OutboxModule],
  providers: [EmailService, PromotionEmailService, PromotionEmailScanService],
  exports: [EmailService, PromotionEmailService, PromotionEmailScanService],
})
export class EmailModule {}
