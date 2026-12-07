'use client';
import { useState } from 'react';
import { generated } from '@semochal/api-client';
import { FeaturedContestShowcase } from '@/components/contests/FeaturedContestShowcase';
import { challengeToContest } from '@/components/contests/challenge-to-contest';

// 합격확률순 공모전 찾기 — 섹션 '더보기'와 상단 배너가 같은 화면으로 보낸다.
export const PASS_RATE_EXPLORE_HREF = '/explore?sort=passRate';

/** '합격확률이 높아요!': 홈 '가장 인기많은 공모전'과 같은 대표 카드 + 가로 레일 레이아웃. */
export function RecommendedContests() {
  // D-day 계산 기준 시각은 마운트 시 한 번만 잡는다.
  const [now] = useState(() => Date.now());
  const query = generated.useListChallenges({ sort: 'passRate', includeClosed: false, limit: 6 });
  const contests = (query.data?.data.items ?? []).map((challenge) =>
    challengeToContest(challenge, now),
  );
  return (
    <FeaturedContestShowcase
      title="합격확률이 높아요!"
      titleId="people-pass-rate-title"
      contests={contests}
      moreHref={PASS_RATE_EXPLORE_HREF}
    />
  );
}
