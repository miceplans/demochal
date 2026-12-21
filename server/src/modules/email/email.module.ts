import { Module } from '@nestjs/common';
import { OutboxModule } from '../../outbox/outbox.module.js';
import { EmailService } from './email.service.js';
import { PromotionEmailService } from './promotion/promotion-email.service.js';

@Module({
  imports: [OutboxModule],
  providers: [EmailService, PromotionEmailService],
  exports: [EmailService, PromotionEmailService],
})
export class EmailModule {}
