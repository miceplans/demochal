import { isUuid } from '@/lib/uuid';

/**
 * 서버 챌린지(UUID)면 상세로, 그 밖의 id면 상세가 없으므로 탐색으로 연결한다.
 * 공개 순번(publicNo)이 있으면 짧은 주소를 쓴다. UUID 주소도 상세 페이지가 순번 주소로 이동시킨다.
 */
export function contestHref(id: string, publicNo?: number) {
  return isUuid(id) ? `/contests/${publicNo ?? id}` : '/explore';
}

/** 챌린지의 팀 모집 탭. 상세가 없는 id면 전체 팀 모집 목록으로 연결한다. */
export function contestTeamsHref(id: string, publicNo?: number) {
  return isUuid(id) ? `/contests/${publicNo ?? id}/teams` : '/teams';
}

/** 상세 URL의 [id]가 공개 순번 형식인지(서버와 같은 9자리 상한). */
export function isPublicNo(id: string): boolean {
  return /^[1-9]\d{0,8}$/.test(id);
}
