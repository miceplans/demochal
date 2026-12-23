import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt-auth.guard.js';
import { Public } from '../auth/public.decorator.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { ChallengesService } from '../challenges/challenges.service.js';
import { AdsService } from './ads.service.js';
import { AdReportQueryDto } from './dto/ad-report-query.dto.js';
import { CreateAdDto } from './dto/create-ad.dto.js';
import { UpdateAdContentDto } from './dto/update-ad-content.dto.js';
import { UpdateAdDto } from './dto/update-ad.dto.js';
import { RecordAdEventDto } from './dto/record-ad-event.dto.js';

@Controller('ads')
export class AdsController {
  constructor(
    private readonly adsService: AdsService,
    private readonly businessesService: BusinessesService,
    private readonly challengesService: ChallengesService,
  ) {}

  @Public()
  @Get('products')
  listProducts() {
    return this.adsService.listProducts();
  }

  @Public()
  @Get('public')
  listPublic(@Query('placement') placement: 'hero' | 'gallery') {
    if (placement !== 'hero' && placement !== 'gallery') {
      throw new BadRequestException('placement must be hero or gallery');
    }
    return this.adsService.listPublic(placement);
  }

  /** 홈 AI 추천 맨 앞 공모전 광고. 접수가 끝났거나 비공개로 바뀐 공모전은 빠진다. */
  @Public()
  @Get('recommended')
  listRecommended() {
    return this.listContestAds('recommend');
  }

  /** 전체 챌린지 첫 줄 맨 오른쪽 공모전 광고. 게재 중인 광고가 없으면 빈 배열. */
  @Public()
  @Get('explore')
  listExplore() {
    return this.listContestAds('explore');
  }

  private async listContestAds(placement: 'recommend' | 'explore') {
    const active = await this.adsService.listActiveContestAds(placement);
    const cards = await this.challengesService.listOpenCards(active.map((ad) => ad.challengeId));
    const byId = new Map(cards.map((card) => [card.id, card]));
    return active.flatMap(({ adId, challengeId }) => {
      const challenge = byId.get(challengeId);
      return challenge ? [{ adId, challenge }] : [];
    });
  }

  @Get()
  async listMine(
    @Query('status') status: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const business = await this.businessesService.findByOwner(user.id);
    return this.adsService.listMine(business?.id ?? '', status);
  }

  @Post()
  async create(@Body() dto: CreateAdDto, @CurrentUser() user: AuthenticatedUser) {
    const business = await this.businessesService.findByOwner(user.id);
    if (!business) throw new UnauthorizedException('기업 계정이 필요합니다.');
    return this.adsService.create(dto, business.id, user.id);
  }

  @Patch(':id/content')
  updateContent(
    @Param('id') id: string,
    @Body() dto: UpdateAdContentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adsService.updateContent(id, dto, user);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAdDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adsService.updateStatus(id, dto, user);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.adsService.deletePending(id, user);
  }

  @Get(':id/report')
  report(
    @Param('id') id: string,
    @Query() query: AdReportQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adsService.report(id, query, user);
  }

  @Public()
  @Post(':id/impressions')
  recordImpression(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordAdEventDto = {}) {
    return this.adsService.recordEvent(id, 'impressions', dto);
  }

  @Public()
  @Post(':id/clicks')
  recordClick(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordAdEventDto = {}) {
    return this.adsService.recordEvent(id, 'clicks', dto);
  }
}
