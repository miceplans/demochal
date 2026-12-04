'use client';
import { useState } from 'react';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { FeaturedContestShowcase } from '@/components/contests/FeaturedContestShowcase';
import { challengeToContest } from '@/components/contests/challenge-to-contest';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import type { PersonCardModel } from './person';
import { DEFAULT_PROFILE_IMAGE } from './PeopleRecommendations.logic';

const Section = styled.section({ display: 'flex', flexDirection: 'column', gap: 10 });
const Heading = styled.h2({
  ...textStyle.h2,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  margin: 0,
  color: c.gray900,
  '& img': { width: 26, height: 26, objectFit: 'cover', borderRadius: '50%' },
});
const PeopleRow = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 165px)',
  gap: 20,
  [mobile]: { gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))' },
});
const Card = styled.article({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 12,
  padding: 20,
  border: `1px solid ${c.gray100}`,
  borderRadius: 8,
  background: c.white,
  cursor: 'pointer',
  '&:hover, &:focus-within': { boxShadow: '0 4px 12px rgb(0 0 0 / 6%)' },
});
const Avatar = styled.img({
  width: 147,
  height: 147,
  borderRadius: '50%',
  background: c.gray100,
  objectFit: 'cover',
});
const Name = styled.span({ ...textStyle.h1_2, color: c.gray900, wordBreak: 'break-word' });
const Chips = styled.div({ display: 'flex', flexWrap: 'wrap', gap: 4 });
const Badge = styled.span<{ tone: 'gray' | 'blue' }>(({ tone }) => ({
  ...textStyle.finePrint,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  height: 20,
  padding: '0 9px',
  borderRadius: 7.6,
  background: tone === 'blue' ? c.lightBlue : c.gray100,
  color: tone === 'blue' ? c.primary : c.gray900,
  '& img': { width: 11, height: 11 },
}));
const StackChip = styled.span({
  ...textStyle.finePrint,
  display: 'inline-flex',
  alignItems: 'center',
  height: 20,
  padding: '0 10px',
  borderRadius: 15,
  background: c.gray100,
  color: c.gray900,
});

function RecommendedPersonCard({
  person,
  onSelect,
}: {
  person: PersonCardModel;
  onSelect: (person: PersonCardModel) => void;
}) {
  const badges = [
    ...(person.hasGithub ? [{ label: '깃허브 인증', tone: 'gray' as const }] : []),
    ...(person.hasPortfolio ? [{ label: '포트폴리오', tone: 'blue' as const }] : []),
  ];
  const knownBadges = new Set(badges.map((badge) => badge.label));
  for (const label of person.badges ?? []) {
    if (!knownBadges.has(label)) {
      badges.push({ label, tone: 'gray' });
      knownBadges.add(label);
    }
  }
  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`${person.name ?? '이름 없음'} 스카우트하기`}
      onClick={() => onSelect(person)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(person);
        }
      }}
    >
      <Avatar src={person.profileImageUrl ?? DEFAULT_PROFILE_IMAGE} alt="" />
      <Name>{person.name ?? '이름 없음'}</Name>
      {badges.length > 0 && (
        <Chips>
          {badges.map(({ label, tone }) => (
            <Badge key={label} tone={tone}>
              {tone !== 'gray' || label === '깃허브 인증' ? (
                // eslint-disable-next-line @next/next/no-img-element -- 크기가 CSS로 정해지는 정적 아이콘이라 next/image의 고정 크기 계약과 맞지 않는다.
                <img
                  src={
                    label === '깃허브 인증'
                      ? '/assets/people/github-badge.svg'
                      : '/assets/people/portfolio-badge.svg'
                  }
                  alt=""
                />
              ) : null}
              {label}
            </Badge>
          ))}
        </Chips>
      )}
      {(person.stacks ?? []).length > 0 && (
        <Chips>
          {(person.stacks ?? []).slice(0, 3).map((stack) => (
            <StackChip key={stack}>{stack}</StackChip>
          ))}
        </Chips>
      )}
    </Card>
  );
}

/** 추천 인물 카드를 누르면 스카우트 모달을 연다(부모가 모달을 소유). */
export function RecommendedPeople({ onSelect }: { onSelect: (person: PersonCardModel) => void }) {
  const query = generated.useListRecommendedPeople({ limit: 3 });
  const people = query.data?.status === 200 ? query.data.data : [];
  if (people.length === 0) return null;
  return (
    <Section id="recommended-people" style={{ scrollMarginTop: 80 }}>
      <Heading>
        {/* eslint-disable-next-line @next/next/no-img-element -- 크기가 CSS로 정해지는 정적 아이콘이라 next/image의 고정 크기 계약과 맞지 않는다. */}
        <img src="/assets/people/recommend-icon.webp" alt="" />
        나와 맞는 사람 찾기
      </Heading>
      <PeopleRow>
        {people.map((person) => (
          <RecommendedPersonCard key={person.id} person={person} onSelect={onSelect} />
        ))}
      </PeopleRow>
    </Section>
  );
}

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
