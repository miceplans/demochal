import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt-auth.guard.js';
import { BizService } from './biz.service.js';
import { BizDashboardQueryDto } from './dto/biz-dashboard-query.dto.js';

@Controller('biz')
export class BizController {
  constructor(private readonly bizService: BizService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthenticatedUser, @Query() query: BizDashboardQueryDto) {
    return this.bizService.dashboard(user.id, query);
  }
}
