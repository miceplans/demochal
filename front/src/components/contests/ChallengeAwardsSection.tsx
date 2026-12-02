'use client';

import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { colors as c, mobileFontSize } from '@/styles/design';

// 없으면 그리지 않는 부가 섹션이라 조회 실패를 전역 에러 토스트로 알리지 않는다(HomePage 관례).
const silentQuery = { query: { meta: { silentError: true } } };

/** 공개 챌린지 상세의 수상작 섹션. 등록된 수상작이 없으면 아무것도 그리지 않는다. */
export function ChallengeAwardsSection({ challengeId }: { challengeId: string }) {
  const awardsQuery = generated.useListChallengeAwards(challengeId, silentQuery);
  const awards = awardsQuery.data?.status === 200 ? awardsQuery.data.data : [];
  if (awards.length === 0) return null;
  return (
    <section aria-label="수상작">
      <Heading>수상작</Heading>
      <List>
        {awards.map((award) => (
          <li key={award.id}>
            <Rank>{award.rank}</Rank> {award.winnerName}
          </li>
        ))}
      </List>
    </section>
  );
}

const Heading = styled.h2({ fontSize: mobileFontSize(15), marginBottom: 10 });
const List = styled.ul({
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  padding: 0,
  margin: 0,
  listStyle: 'none',
  color: c.gray900,
});
const Rank = styled.strong({ color: c.primary });
