import { ApiError, generated } from '@semochal/api-client';
import { cache } from 'react';
import { configureServerApi } from '@/lib/server-api';
import { isUuid } from '@/lib/uuid';

type ChallengeLookup = {
  /** 공개(published) 공모전. 미공개·조회 실패면 null. */
  challenge:
    Extract<Awaited<ReturnType<typeof generated.getChallenge>>, { status: 200 }>['data'] | null;
  /** 확실히 없는 공모전(형식이 틀린 ID, 공개 API 404) — 404 페이지로 응답한다(soft 404 방지). */
  missing: boolean;
};

// 메타데이터·JSON-LD·본문 선조회용 공개 공모전 조회. API 장애·타임아웃은 missing으로 보지 않고
// 페이지를 그대로 렌더해 클라이언트 조회에 맡긴다(일시 장애로 404를 내 색인에서 빠지지 않게).
export const loadChallenge = cache(async (id: string): Promise<ChallengeLookup> => {
  if (!isUuid(id)) return { challenge: null, missing: true };
  if (!configureServerApi()) return { challenge: null, missing: false };
  try {
    const res = await generated.getChallenge(id);
    return {
      challenge: res.status === 200 && res.data.status === 'published' ? res.data : null,
      missing: false,
    };
  } catch (error) {
    // HttpClient는 2xx가 아니면 ApiError를 던진다 — 404만 '없는 공모전'으로 본다.
    return { challenge: null, missing: error instanceof ApiError && error.status === 404 };
  }
});
