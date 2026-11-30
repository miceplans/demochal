import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt-auth.guard.js';
import { BookmarksService } from './bookmarks.service.js';
import { ToggleBookmarkDto } from './dto/toggle-bookmark.dto.js';

@Controller('challenges')
export class ChallengeBookmarksController {
  constructor(private readonly bookmarksService: BookmarksService) {}

  @Put(':id/bookmark')
  toggle(
    @Param('id') id: string,
    @Body() dto: ToggleBookmarkDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.bookmarksService.toggle(user.id, id, dto.bookmarked);
  }

  @Get(':id/bookmark-stats')
  bookmarkStats(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.bookmarksService.bookmarkStats(id, user.id);
  }
}
