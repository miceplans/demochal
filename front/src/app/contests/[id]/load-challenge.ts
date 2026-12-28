import { ApiError, generated } from '@semochal/api-client';
import { cache } from 'react';
import { isPublicNo } from '@/components/contests/contest-links';
import { configureServerApi } from '@/lib/server-api';
import { isUuid } from '@/lib/uuid';

type ChallengeLookup = {
  /** 공개(published·closed) 공모전. 미공개·조회 실패면 null. */
  challenge:
    Extract<Awaited<ReturnType<typeof generated.getChallenge>>, { status: 200 }>['data'] | null;
  /** 조회된 공모전의 UUID와 대표 주소 키(순번, 없으면 UUID). 마감된 공고도 담는다. 조회 실패면 null. */
  ref: { id: string; key: string } | null;
  /** 확실히 없는 공모전(형식이 틀린 ID, 공개 API 404) — 404 페이지로 응답한다(soft 404 방지). */
  missing: boolean;
};

// 메타데이터·JSON-LD·본문 선조회용 공개 공모전 조회. API 장애·타임아웃은 missing으로 보지 않고
// 페이지를 그대로 렌더해 클라이언트 조회에 맡긴다(일시 장애로 404를 내 색인에서 빠지지 않게).
export const loadChallenge = cache(async (id: string): Promise<ChallengeLookup> => {
  const byPublicNo = isPublicNo(id);
  if (!byPublicNo && !isUuid(id)) return { challenge: null, ref: null, missing: true };
  if (!configureServerApi()) {
    if (byPublicNo) throw new Error('API 주소가 없어 공모전 순번을 조회할 수 없습니다.');
    return { challenge: null, ref: null, missing: false };
  }
  try {
    const res = await generated.getChallenge(id);
    if (
      res.status !== 200 ||
      res.data.visibility === 'private' ||
      !['published', 'closed'].includes(res.data.status)
    ) {
      return { challenge: null, ref: null, missing: true };
    }
    return {
      challenge: res.data,
      ref: { id: res.data.id, key: String(res.data.publicNo ?? res.data.id) },
      missing: false,
    };
  } catch (error) {
    // HttpClient는 2xx가 아니면 ApiError를 던진다 — 404만 '없는 공모전'으로 본다.
    const missing = error instanceof ApiError && error.status === 404;
    // 순번 주소는 UUID를 모르면 클라이언트 조회로 넘길 수 없다 — 일시 장애는 5xx로 알려 크롤러가 다시 오게 한다.
    if (byPublicNo && !missing) throw error;
    return { challenge: null, ref: null, missing };
  }
});
