'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { generated } from '@semochal/api-client';
import { UserShell, Content } from '@/components/common/UserShell';
import { Muted, Stack } from '@/components/common/Primitives';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import type { PersonCardModel } from './person';
import { PersonCard } from './PersonCard';
import { ScoutModal } from './ScoutModal';

// 팀원 찾기 상단 배너 "지금 사용하기"의 전용 페이지.
// 진입하면 레이더 이미지를 로딩으로 보여준 뒤, GET /people/recommended(내 프로필 기준)를 목록으로 보여준다.
const LIMIT = 20;
// 응답이 빨라도 레이더가 깜빡이고 사라지지 않게 최소 노출 시간을 둔다.
export const MIN_RADAR_MS = 1500;

const sweep = keyframes({ to: { transform: 'rotate(360deg)' } });

const Radar = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 24,
  padding: '72px 0',
  '& p': { ...textStyle.h3, margin: 0, color: c.gray700 },
});
const RadarImage = styled.div({
  position: 'relative',
  width: 240,
  height: 240,
  animation: `${sweep} 2.4s linear infinite`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
  [mobile]: { width: 200, height: 200 },
});
const Title = styled.h1({ ...textStyle.h1_2, margin: 0, color: c.gray900 });
const Grid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  gap: 20,
  '@media (max-width: 1100px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
  [mobile]: { gridTemplateColumns: '1fr' },
});
const Empty = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  padding: '72px 0',
  textAlign: 'center',
  '& strong': { ...textStyle.h3, color: c.gray900 },
});

function RadarLoading() {
  return (
    <Radar role="status">
      <RadarImage aria-hidden>
        <Image src="/assets/people/match-radar.webp" alt="" fill sizes="240px" priority />
      </RadarImage>
      <p>나와 맞는 사람을 찾는 중이에요</p>
    </Radar>
  );
}

export function PeopleMatchPage() {
  const [scoutTarget, setScoutTarget] = useState<PersonCardModel | null>(null);
  const [radarDone, setRadarDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setRadarDone(true), MIN_RADAR_MS);
    return () => clearTimeout(timer);
  }, []);

  const query = generated.useListRecommendedPeople({ limit: LIMIT });
  const people = query.data?.status === 200 ? query.data.data : [];
  const loading = query.isPending || !radarDone;

  return (
    <UserShell title="나와 맞는 사람 찾기">
      <Content>
        <Stack gap={28}>
          <Title>나와 맞는 사람 찾기</Title>
          {loading && <RadarLoading />}
          {!loading && query.isError && <Muted>추천 목록을 불러오지 못했어요.</Muted>}
          {!loading && query.isSuccess && people.length === 0 && (
            <Empty>
              <strong>나와 맞는 분을 찾지 못했어요</strong>
              <Muted>프로필에 기술스택·지역을 채우면 더 잘 맞는 분을 찾아드려요.</Muted>
            </Empty>
          )}
          {!loading && people.length > 0 && (
            <Grid>
              {people.map((person) => (
                <PersonCard key={person.id} person={person} onSelect={setScoutTarget} />
              ))}
            </Grid>
          )}
        </Stack>
      </Content>
      <ScoutModal person={scoutTarget} onClose={() => setScoutTarget(null)} />
    </UserShell>
  );
}
