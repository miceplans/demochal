const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 서버 챌린지(UUID)면 상세로, 그 밖의 id면 상세가 없으므로 탐색으로 연결한다. */
export function contestHref(id: string) {
  return UUID_PATTERN.test(id) ? `/contests/${id}` : '/explore';
}

/** 챌린지의 팀 모집 탭. 상세가 없는 id면 전체 팀 모집 목록으로 연결한다. */
export function contestTeamsHref(id: string) {
  return UUID_PATTERN.test(id) ? `/contests/${id}/teams` : '/teams';
}
