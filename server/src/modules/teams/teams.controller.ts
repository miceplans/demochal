import {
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
import { OptionalJwtAuthGuard, type AuthenticatedUser } from '../auth/jwt-auth.guard.js';
import { Public } from '../auth/public.decorator.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { InviteTeamDto } from './dto/invite-team.dto.js';
import { JoinTeamDto } from './dto/join-team.dto.js';
import { DecideTeamMembersDto } from './dto/decide-team-members.dto.js';
import { UpdateTeamMemberDto } from './dto/update-team-member.dto.js';
import { TeamsService } from './teams.service.js';

@Controller('teams')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Public()
  @Get()
  list(
    @Query('challengeId') challengeId?: string,
    @Query('role') role?: string,
    @Query('region') region?: string,
    @Query('q') q?: string,
  ) {
    return this.teamsService.list({ challengeId, role, region, q });
  }

  @Get('recommended')
  listRecommended(@CurrentUser() user: AuthenticatedUser, @Query('limit') limit?: string) {
    return this.teamsService.listRecommended(user.id, limit ? Number(limit) : undefined);
  }

  @Get('applications/me')
  listMyApplications(@CurrentUser() user: AuthenticatedUser) {
    return this.teamsService.listMyApplications(user.id);
  }

  @Get('managed')
  listManaged(@CurrentUser() user: AuthenticatedUser) {
    return this.teamsService.listManaged(user.id);
  }

  @Post()
  create(@Body() dto: CreateTeamDto, @CurrentUser() user: AuthenticatedUser) {
    return this.teamsService.create(dto, user);
  }

  @Get('offers/:memberId')
  getOffer(
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.teamsService.getOffer(memberId, user);
  }

  @Get(':id/scout-quota')
  getScoutQuota(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.teamsService.getScoutQuota(id, user);
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.teamsService.findById(id, user);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.teamsService.remove(id, user);
  }

  @Post(':id/join')
  join(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: JoinTeamDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.teamsService.join(id, dto, user.id);
  }

  @Post(':id/invite')
  invite(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteTeamDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.teamsService.invite(id, dto, user);
  }

  // 지원자 결과 일괄 전송 — 전부 반영되거나 전부 실패한다.
  @Post(':id/members/decisions')
  @HttpCode(200)
  decideMembers(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideTeamMembersDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.teamsService.decideMembers(id, dto, user);
  }

  @Patch(':id/members/:memberId')
  updateMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateTeamMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.teamsService.updateMember(id, memberId, dto, user);
  }
}
