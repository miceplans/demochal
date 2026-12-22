'use client';
import { useDeferredValue, useMemo, useState } from 'react';
import { LoadingState } from '@/components/common/LoadingState';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { useViewState } from '@/lib/navigation-history';
import type { PersonCardModel } from './person';
import { UserShell, Content } from '@/components/common/UserShell';
import { Icon, Input, Muted, Stack } from '@/components/common/Primitives';
import { Dropdown } from '@/components/ui/Dropdown';
import { regionGroups, roles, skillCatalog } from '@/data/user-design';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { PeopleBanners } from './PeopleBanners';
import { PersonCard } from './PersonCard';
import { RecommendedContests } from './PeopleRecommendations';
import { ScoutModal } from './ScoutModal';

const ALL = '';
const sortOptions = [
  { value: 'recent', label: '최신 활동 순' },
  { value: 'name', label: '이름 순' },
];

const Filters = styled.div({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 12,
  [mobile]: { '& > .search': { width: '100%' } },
});
// 돋보기 아이콘 + 입력창을 한 테두리 안에 둔다(UserShell 검색창과 같은 구성).
const SearchBox = styled.label({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  width: 250,
  height: 40,
  padding: '0 14px',
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  background: c.white,
  '&:hover:not(:focus-within)': { borderColor: c.gray300 },
  '&:focus-within': { borderColor: c.primary },
  '& input': { border: 0, padding: 0, height: '100%', background: 'transparent' },
  '& input:focus': { outline: 'none', boxShadow: 'none' },
});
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
  padding: '96px 0',
  textAlign: 'center',
  '& strong': { ...textStyle.h3, color: c.gray900 },
});

// 옵션은 서비스 공통 목록(포지션·지역 묶음·스킬) 기준이다. 목록에 없는 값으로 저장된 사용자도
// 거를 수 있게, 필터가 걸리지 않은 전체 목록의 값 중 공통 목록에 없는 것은 뒤에 덧붙인다.
const extras = (catalog: string[], values: (string | null | undefined)[]) => {
  const known = new Set(catalog.map((v) => v.toLowerCase()));
  return [...new Set(values.filter((v): v is string => Boolean(v)))]
    .filter((v) => !known.has(v.toLowerCase()))
    .sort();
};
const withAll = (label: string, values: string[]) => [
  { value: ALL, label },
  ...values.map((value) => ({ value, label: value })),
];
const regionMembers = new Set(regionGroups.flatMap((group) => group.members));

/** `/people?position=·region=·stack=` 진입 값 중 공통 목록에 있는 것만 초기 필터로 받는다. */
export function PeoplePage({
  initialPosition,
  initialRegion,
  initialStack,
}: {
  initialPosition?: string;
  initialRegion?: string;
  initialStack?: string;
}) {
  const [q, setQ] = useViewState('people.q', '');
  const [sort, setSort] = useViewState<'recent' | 'name'>('people.sort', 'recent');
  const [position, setPosition] = useViewState(
    'people.position',
    () => roles.find((x) => x === initialPosition) ?? ALL,
  );
  const [region, setRegion] = useViewState(
    'people.region',
    () => regionGroups.find((x) => x.label === initialRegion)?.members.join(',') ?? ALL,
  );
  const [stack, setStack] = useViewState(
    'people.stack',
    () => skillCatalog.find((x) => x === initialStack) ?? ALL,
  );
  const [scoutTarget, setScoutTarget] = useState<PersonCardModel | null>(null);
  const deferredQ = useDeferredValue(q);

  const query = generated.useListPeople({
    ...(deferredQ.trim() && { q: deferredQ.trim() }),
    sort,
    ...(position && { position }),
    ...(region && { region }),
    ...(stack && { stack }),
  });
  const everyone = generated.useListPeople({ sort: 'recent' }, { query: { staleTime: 60_000 } });
  const people = query.data?.status === 200 ? query.data.data : [];
  const options = useMemo(() => {
    const all = everyone.data?.status === 200 ? everyone.data.data : [];
    return {
      position: withAll('포지션', [
        ...roles,
        ...extras(
          roles,
          all.map((p) => p.position),
        ),
      ]),
      // 지역은 도 단위 묶음으로 고르고, 값은 묶음의 시·도 목록(콤마 OR 필터)이다.
      region: [
        { value: ALL, label: '지역' },
        ...regionGroups.map((group) => ({ value: group.members.join(','), label: group.label })),
        ...extras(
          [...regionMembers],
          all.map((p) => p.region),
        ).map((value) => ({
          value,
          label: value,
        })),
      ],
      stack: withAll('스킬', [
        ...skillCatalog,
        ...extras(
          skillCatalog,
          all.flatMap((p) => p.stacks ?? []),
        ),
      ]),
    };
  }, [everyone.data]);

  return (
    <UserShell title="팀원 찾기">
      <Content>
        <Stack gap={28}>
          <PeopleBanners />
          <Stack gap={20}>
            <Filters>
              <SearchBox className="search" role="search">
                <Icon src="/assets/icons/search.webp" size={16} alt="" />
                <Input
                  aria-label="닉네임으로 검색"
                  placeholder="닉네임으로 검색"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </SearchBox>
              <Dropdown
                aria-label="정렬"
                width={171}
                value={sort}
                onChange={(v) => setSort(v === 'name' ? 'name' : 'recent')}
                options={sortOptions}
              />
              <Dropdown
                aria-label="포지션"
                width={171}
                placeholder="포지션"
                value={position}
                onChange={setPosition}
                options={options.position}
              />
              <Dropdown
                aria-label="지역"
                width={171}
                placeholder="지역"
                value={region}
                onChange={setRegion}
                options={options.region}
              />
              <Dropdown
                aria-label="스킬"
                width={171}
                placeholder="스킬"
                value={stack}
                onChange={setStack}
                options={options.stack}
              />
            </Filters>
            {query.isPending && <LoadingState label="불러오는 중이에요." />}
            {query.isError && <Muted>목록을 불러오지 못했어요.</Muted>}
            {query.isSuccess && people.length === 0 && (
              <Empty>
                <strong>조건에 맞는 분이 없어요</strong>
                <Muted>선택한 필터 조건에 맞는 분이 없어요. 조건을 조금 넓혀보세요.</Muted>
              </Empty>
            )}
            {people.length > 0 && (
              <Grid>
                {people.map((person) => (
                  <PersonCard key={person.id} person={person} onSelect={setScoutTarget} />
                ))}
              </Grid>
            )}
          </Stack>
          <RecommendedContests />
        </Stack>
      </Content>
      <ScoutModal person={scoutTarget} onClose={() => setScoutTarget(null)} />
    </UserShell>
  );
}
