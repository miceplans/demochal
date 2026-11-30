import { describe, expect, it, vi } from 'vitest';
import { ChallengeBookmarksController } from './challenge-bookmarks.controller.js';
import { IS_PUBLIC_KEY } from '../auth/public.decorator.js';
import type { BookmarksService } from './bookmarks.service.js';

function createController() {
  const bookmarksService = {
    toggle: vi.fn(),
    bookmarkStats: vi.fn(),
  };
  const controller = new ChallengeBookmarksController(
    bookmarksService as unknown as BookmarksService,
  );
  return { controller, bookmarksService };
}

describe('ChallengeBookmarksController', () => {
  it('북마크 토글과 관심 현황 통계는 @Public이 아니다 — 전역 JwtAuthGuard가 로그인을 강제한다', () => {
    // JwtAuthGuard가 APP_GUARD로 전역 등록돼 있으므로, 통계(다른 사용자 속성 집계)가
    // 비로그인에 열리지 않는 계약은 IS_PUBLIC_KEY 부재로 고정한다.
    expect(
      Reflect.getMetadata(IS_PUBLIC_KEY, ChallengeBookmarksController.prototype.toggle),
    ).not.toBe(true);
    expect(
      Reflect.getMetadata(IS_PUBLIC_KEY, ChallengeBookmarksController.prototype.bookmarkStats),
    ).not.toBe(true);
  });

  it('bookmark-stats는 경로 id와 조회자 id를 서비스에 위임한다', async () => {
    const { controller, bookmarksService } = createController();
    bookmarksService.bookmarkStats.mockResolvedValue({ total: 0, unlocked: false, stats: null });

    const result = await controller.bookmarkStats('challenge-1', { id: 'viewer-1' } as never);

    expect(bookmarksService.bookmarkStats).toHaveBeenCalledWith('challenge-1', 'viewer-1');
    expect(result).toEqual({ total: 0, unlocked: false, stats: null });
  });
});
