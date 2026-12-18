import { Module } from '@nestjs/common';
import { ApplicationsController } from './applications.controller.js';
import { ApplicationsService } from './applications.service.js';
import { ApplicationEmailsService } from './application-emails.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { FilesModule } from '../files/files.module.js';
import { OutboxModule } from '../../outbox/outbox.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [AuthModule, FilesModule, NotificationsModule, OutboxModule],
  controllers: [ApplicationsController],
  providers: [ApplicationsService, ApplicationEmailsService],
})
export class ApplicationsModule {}
