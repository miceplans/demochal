import { Module } from '@nestjs/common';
import { BusinessMetricsService } from './business-metrics.service.js';

// 워커 전용: 서비스 지표를 CloudWatch로 올려 Grafana에서 본다(worker.ts).
@Module({
  providers: [BusinessMetricsService],
  exports: [BusinessMetricsService],
})
export class MetricsModule {}
