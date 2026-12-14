import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { FilesModule } from '../files/files.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { VerificationsController } from './verifications.controller.js';
import { VerificationsService } from './verifications.service.js';
import { VerificationDocumentRetentionService } from './verification-document-retention.service.js';
import { BusinessRegistrationNumberPurgeService } from './business-registration-number-purge.service.js';
import { NtsClient } from './clients/nts.client.js';

// Imported by AppModule (HTTP: submit/get) and WorkerModule (document retention and
// business registration number purge scans).
@Module({
  imports: [NotificationsModule, FilesModule, AuthModule],
  controllers: [VerificationsController],
  providers: [
    VerificationsService,
    VerificationDocumentRetentionService,
    BusinessRegistrationNumberPurgeService,
    NtsClient,
  ],
  exports: [
    VerificationsService,
    VerificationDocumentRetentionService,
    BusinessRegistrationNumberPurgeService,
  ],
})
export class VerificationsModule {}
