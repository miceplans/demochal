import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '../../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../../auth/jwt-auth.guard.js';
import { DeletePushSubscriptionDto, SavePushSubscriptionDto } from './push-subscription.dto.js';
import { PushSubscriptionsService } from './push-subscriptions.service.js';

@Controller('push')
export class PushController {
  constructor(private readonly pushSubscriptionsService: PushSubscriptionsService) {}

  @Get('config')
  getConfig() {
    return this.pushSubscriptionsService.getConfig();
  }

  @Post('subscriptions')
  @HttpCode(200)
  save(@Body() dto: SavePushSubscriptionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.pushSubscriptionsService.save(user.id, dto);
  }

  @Delete('subscriptions')
  remove(@Body() dto: DeletePushSubscriptionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.pushSubscriptionsService.remove(user.id, dto);
  }
}
