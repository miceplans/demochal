'use client';
import { useState } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { LoadingState } from '@/components/common/LoadingState';
import { UserShell, Content } from '@/components/common/UserShell';
import { Chip, Muted, Panel, Stack, Wrap } from '@/components/common/Primitives';
import { regionGroups, roles, skillCatalog } from '@/data/user-design';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import type { PersonCardModel } from './person';
import { PersonCard } from './PersonCard';
import { ScoutModal } from './ScoutModal';

// 팀원 찾기 배너 "필요한 팀원을 추천기능으로 찾아보세요"의 전용 페이지.
// 필요한 포지션·기술스택·지역을 고르면 GET /people/recommended가 일치도순으로 추천한다.
// 아무것도 고르지 않으면 내 프로필(기술스택·지역) 기준 추천을 보여준다.
const LIMIT = 20;

const Header = styled.div({
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'space-between',
  gap: 16,
  '& h1': { ...textStyle.h1_2, margin: 0, color: c.gray900 },
  '& a': { ...textStyle.caption, color: c.gray500, textDecoration: 'none' },
  '& a:hover': { color: c.gray700 },
});
const Group = styled.fieldset({
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  margin: 0,
  padding: 0,
  border: 0,
  '& legend': { ...textStyle.h3, padding: 0, marginBottom: 12, color: c.gray900 },
  '& legend span': { ...textStyle.caption, marginLeft: 6, color: c.gray500 },
});
const Footer = styled.div({
  display: 'flex',
  justifyContent: 'flex-end',
  '& button': {
    ...textStyle.caption,
    border: 0,
    padding: 0,
    background: 'none',
    color: c.gray500,
    cursor: 'pointer',
  },
  '& button:hover:not(:disabled)': { color: c.gray700 },
  '& button:disabled': { cursor: 'default', opacity: 0.5 },
});
const ResultTitle = styled.h2({ ...textStyle.h2_2, margin: 0, color: c.gray900 });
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

const toggle = (list: string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

function ChipGroup({
  legend,
  options,
  selected,
  onToggle,
}: {
  legend: string;
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <Group>
      <legend>
        {legend}
        <span>여러 개 선택 가능</span>
      </legend>
      <Wrap>
        {options.map((option) => (
          <Chip
            key={option}
            type="button"
            selected={selected.includes(option)}
            aria-pressed={selected.includes(option)}
            onClick={() => onToggle(option)}
          >
            {option}
          </Chip>
        ))}
      </Wrap>
    </Group>
  );
}

export function PeopleRecommendPage() {
  const [positions, setPositions] = useState<string[]>([]);
  const [stacks, setStacks] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [scoutTarget, setScoutTarget] = useState<PersonCardModel | null>(null);

  const hasCriteria = positions.length + stacks.length + regions.length > 0;
  const query = generated.useListRecommendedPeople({
    limit: LIMIT,
    ...(positions.length > 0 && { position: positions.join(',') }),
    ...(stacks.length > 0 && { stack: stacks.join(',') }),
    ...(regions.length > 0 && {
      region: regionGroups
        .filter((group) => regions.includes(group.label))
        .flatMap((group) => group.members)
        .join(','),
    }),
  });
  const people = query.data?.status === 200 ? query.data.data : [];

  return (
    <UserShell title="팀원 추천">
      <Content>
        <Stack gap={28}>
          <Header>
            <div>
              <h1>필요한 팀원을 추천받아 보세요</h1>
              <Muted>포지션·기술스택·지역을 고르면 가장 잘 맞는 사람부터 보여드려요.</Muted>
            </div>
            <Link href="/people">팀원 찾기로 돌아가기</Link>
          </Header>
          <Panel>
            <Stack gap={24}>
              <ChipGroup
                legend="포지션"
                options={roles}
                selected={positions}
                onToggle={(v) => setPositions((prev) => toggle(prev, v))}
              />
              <ChipGroup
                legend="기술스택"
                options={skillCatalog}
                selected={stacks}
                onToggle={(v) => setStacks((prev) => toggle(prev, v))}
              />
              <ChipGroup
                legend="지역"
                options={regionGroups.map((group) => group.label)}
                selected={regions}
                onToggle={(v) => setRegions((prev) => toggle(prev, v))}
              />
              <Footer>
                <button
                  type="button"
                  disabled={!hasCriteria}
                  onClick={() => {
                    setPositions([]);
                    setStacks([]);
                    setRegions([]);
                  }}
                >
                  선택 초기화
                </button>
              </Footer>
            </Stack>
          </Panel>
          <Stack gap={20}>
            <ResultTitle>
              {hasCriteria ? '조건에 맞는 추천 팀원' : '내 프로필 기준 추천 팀원'}
              {query.isSuccess && ` ${people.length}명`}
            </ResultTitle>
            {query.isPending && <LoadingState label="추천 팀원을 찾는 중이에요." />}
            {query.isError && <Muted>추천 목록을 불러오지 못했어요.</Muted>}
            {query.isSuccess && people.length === 0 && (
              <Empty>
                <strong>추천할 분을 찾지 못했어요</strong>
                <Muted>
                  {hasCriteria
                    ? '선택한 조건과 맞는 분이 없어요. 조건을 바꾸거나 더 넓혀보세요.'
                    : '찾는 포지션·기술스택·지역을 선택해 보세요.'}
                </Muted>
              </Empty>
            )}
            {people.length > 0 && (
              <Grid>
                {people.map((person) => (
                  <PersonCard
                    key={person.id}
                    person={person}
                    onSelect={setScoutTarget}
                    matchNote={
                      person.matchPercent == null
                        ? undefined
                        : `${hasCriteria ? '조건과' : '나와'} ${person.matchPercent}% 일치`
                    }
                  />
                ))}
              </Grid>
            )}
          </Stack>
        </Stack>
      </Content>
      <ScoutModal person={scoutTarget} onClose={() => setScoutTarget(null)} />
    </UserShell>
  );
}
