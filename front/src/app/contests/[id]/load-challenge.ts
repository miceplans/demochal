import { generated } from '@semochal/api-client';
import { cache } from 'react';
import { configureServerApi } from '@/lib/server-api';

// 메타데이터·JSON-LD·본문 선조회용 공개 공모전 조회. 실패/미공개는 null로 두어 페이지 렌더를 막지 않는다.
export const loadPublishedChallenge = cache(async (id: string) => {
  if (!configureServerApi()) return null;
  try {
    const res = await generated.getChallenge(id);
    return res.status === 200 && res.data.status === 'published' ? res.data : null;
  } catch {
    return null;
  }
});
