// 같은 브라우저에서 같은 공고를 짧은 시간 안에 다시 열면(새로고침·뒤로가기·탭 여러 개) 조회 1회로 본다.
// 공고 id → 마지막 기록 시각만 localStorage에 둔다(개인정보 없음). 저장소를 못 쓰면 매번 기록한다.
const STORAGE_KEY = 'semochal:challenge-views:v1';
export const VIEW_DEDUPE_WINDOW_MS = 30 * 60 * 1000;

type ViewLog = Record<string, number>;

function readLog(): ViewLog {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const log: ViewLog = {};
    for (const [id, at] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof at === 'number') log[id] = at;
    }
    return log;
  } catch {
    return {};
  }
}

/**
 * 이번 진입을 조회로 기록해야 하면 true를 돌려주고 기록 시각을 남긴다.
 * 같은 공고를 VIEW_DEDUPE_WINDOW_MS 안에 다시 열었으면 false.
 */
export function claimChallengeView(challengeId: string, now: number = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  const log = readLog();
  const last = log[challengeId];
  if (last !== undefined && now - last >= 0 && now - last < VIEW_DEDUPE_WINDOW_MS) return false;
  // 만료된 항목은 지워 저장소가 계속 커지지 않게 한다.
  const next: ViewLog = {};
  for (const [id, at] of Object.entries(log)) {
    if (now - at >= 0 && now - at < VIEW_DEDUPE_WINDOW_MS) next[id] = at;
  }
  next[challengeId] = now;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장 실패(용량·프라이빗 모드)는 중복 제거만 못 할 뿐 조회 기록은 그대로 보낸다.
  }
  return true;
}
