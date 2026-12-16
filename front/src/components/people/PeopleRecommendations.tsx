'use client';
import { useState } from 'react';
import { generated } from '@semochal/api-client';
import { PagedContestSection } from '@/components/contests/PagedContestSection';
import { challengeToContest } from '@/components/contests/challenge-to-contest';

// 합격확률순 공모전 찾기 — 섹션 '더보기'와 상단 배너가 같은 화면으로 보낸다.
export const PASS_RATE_EXPLORE_HREF = '/explore?sort=passRate';

/** '합격확률이 높아요!': 홈 '가장 인기많은 공모전'과 같은 섹션(5개씩 페이지, 모바일 가로 레일). */
export function RecommendedContests() {
  // D-day 계산 기준 시각은 마운트 시 한 번만 잡는다.
  const [now] = useState(() => Date.now());
  const query = generated.useListChallenges({ sort: 'passRate', includeClosed: false, limit: 12 });
  const contests = (query.data?.data.items ?? []).map((challenge) =>
    challengeToContest(challenge, now),
  );
  return (
    <PagedContestSection
      title="합격확률이 높아요!"
      titleId="people-pass-rate-title"
      label="합격확률 높은 공모전"
      contests={contests}
      pending={query.isPending}
      moreHref={PASS_RATE_EXPLORE_HREF}
    />
  );
}
