import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  JwtAuthGuard,
  OptionalJwtAuthGuard,
  type AuthenticatedUser,
} from '../auth/jwt-auth.guard.js';
import { Public } from '../auth/public.decorator.js';
import { ChallengesService } from './challenges.service.js';
import { ChallengeAwardsService } from './challenge-awards.service.js';
import { CreateChallengeAwardDto } from './dto/create-challenge-award.dto.js';
import { CreateChallengeDto } from './dto/create-challenge.dto.js';
import { UpdateChallengeDto } from './dto/update-challenge.dto.js';
import { UpdateChallengeStatusDto } from './dto/update-challenge-status.dto.js';

const parseOptionalInt = (value: string | undefined, name: string) => {
  if (value === undefined || value === '') return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new BadRequestException(`${name} must be an integer`);
  return parsed;
};

@Controller('challenges')
export class ChallengesController {
  constructor(
    private readonly challengesService: ChallengesService,
    private readonly awardsService: ChallengeAwardsService,
  ) {}

  @Get()
  @Public()
  // 합격확률순(sort=passRate)은 로그인 사용자의 관심사를 반영하므로 쿠키가 있으면 사용자를 붙인다.
  @UseGuards(OptionalJwtAuthGuard)
  list(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query('cursor') cursor?: string,
    @Query('limit') limit = '20',
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('targets') targets?: string,
    @Query('organizerType') organizerType?: string,
    @Query('prizeMin') prizeMin?: string,
    @Query('prizeMax') prizeMax?: string,
    @Query('includeClosed') includeClosed?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('theme') theme?: string,
    @Query('topic') topic?: string,
    @Query('includeDescription') includeDescription?: string,
  ) {
    const pageNumber = parseOptionalInt(page, 'page');
    if (pageNumber !== undefined && pageNumber < 1) {
      throw new BadRequestException('page must be 1 or greater');
    }
    return this.challengesService.list({
      page: pageNumber,
      cursor,
      limit: Number(limit),
      q,
      category,
      theme,
      topic,
      targets,
      organizerType,
      prizeMin: parseOptionalInt(prizeMin, 'prizeMin'),
      prizeMax: parseOptionalInt(prizeMax, 'prizeMax'),
      includeClosed: includeClosed !== 'false',
      includeDescription: includeDescription === 'true',
      sort,
      userId: user?.id,
    });
  }

  // 로그인 사용자의 최근 본 공모전(상세 진입 조회 이력 기준). ':id'보다 먼저 선언해야 경로가 가로채이지 않는다.
  @Get('recently-viewed')
  listRecentlyViewed(@CurrentUser() user: AuthenticatedUser, @Query('limit') limit?: string) {
    return this.challengesService.listRecentlyViewed(user.id, limit ? Number(limit) : undefined);
  }

  @Get('recommended')
  listRecommended(@CurrentUser() user: AuthenticatedUser, @Query('limit') limit?: string) {
    return this.challengesService.listRecommended(user.id, limit ? Number(limit) : undefined);
  }

  @Get(':id')
  @Public()
  findOne(@Param('id') id: string) {
    // 공개 주소(/contests/{publicNo})의 순번도 받는다. 9자리까지만 받아 integer 범위를 넘지 않게 한다.
    return /^[1-9]\d{0,8}$/.test(id)
      ? this.challengesService.findByPublicNo(Number(id))
      : this.challengesService.findById(id);
  }

  // 상세 화면 진입 1회 = 조회 1회. GET 상세는 SSR 메타데이터·캐시 재조회로도 불리므로 기록하지 않는다.
  @Post(':id/views')
  @Public()
  // 로그인 사용자는 user_id를 함께 기록해 AI 추천의 조회 이력으로 쓴다.
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(200)
  recordView(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.challengesService.recordView(id, user?.id);
  }

  @Get('mine/:id')
  @UseGuards(JwtAuthGuard)
  findMine(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.challengesService.findMineById(id, user.id);
  }

  @Get(':id/stats')
  @Public()
  getStats(@Param('id') id: string) {
    return this.challengesService.getStats(id);
  }

  @Get('mine/:id/stats')
  @UseGuards(JwtAuthGuard)
  getMineStats(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.challengesService.getStatsForOwner(id, user.id);
  }

  @Get(':id/attachments/:fileId/download')
  @Public()
  getAttachmentDownload(@Param('id') id: string, @Param('fileId') fileId: string) {
    return this.challengesService.getAttachmentDownloadUrl(id, fileId);
  }

  @Get(':id/awards')
  @Public()
  listAwards(@Param('id', ParseUUIDPipe) id: string) {
    return this.awardsService.listPublic(id);
  }

  @Get('mine/:id/awards')
  @UseGuards(JwtAuthGuard)
  listMyAwards(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.awardsService.listForOwner(id, user);
  }

  @Post(':id/awards')
  @UseGuards(JwtAuthGuard)
  createAward(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateChallengeAwardDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.awardsService.create(id, dto, user);
  }

  @Delete(':id/awards/:awardId')
  @UseGuards(JwtAuthGuard)
  removeAward(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('awardId', ParseUUIDPipe) awardId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.awardsService.remove(id, awardId, user);
  }

  @Get(':id/similar')
  @Public()
  listSimilar(@Param('id') id: string) {
    return this.challengesService.listSimilar(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() dto: CreateChallengeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.challengesService.create(dto, user.id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateChallengeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.challengesService.update(id, dto, user);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateChallengeStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.challengesService.updateStatus(id, dto, user.id);
  }
}
